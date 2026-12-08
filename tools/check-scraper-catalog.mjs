import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { loadProfile } from './profiles.mjs';

const safeId = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,200}$/.test(value);
const safeName = value => typeof value === 'string' && /^[A-Za-z_][A-Za-z0-9_]*$/.test(value) && !['__proto__','constructor','prototype'].includes(value);
const types = new Set(['string','number','integer','boolean','options']);

export async function checkScraperCatalog({ environment = 'test', fetcher = fetch } = {}) {
  const profile = loadProfile(environment);
  const request = async (path, label) => {
    let response;
    try { response = await fetcher(profile.apiOrigin + path, { headers: { Accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(15000) }); }
    catch { throw new Error(`The ${label} request failed.`); }
    if (!response.ok) throw new Error(`The ${label} request failed with HTTP ${response.status}.`);
    let payload;
    try { payload = await response.json(); } catch { throw new Error(`Invalid ${label} JSON.`); }
    if (payload?.code !== 0 || payload.data?.schema_version !== '1') throw new Error(`Invalid ${label} envelope.`);
    return payload.data;
  };
  const catalog = await request(profile.sdkOperationsPath, 'catalog');
  if (catalog.resource !== 'web_scraper_sdk' || !Array.isArray(catalog.operations)) throw new Error('Invalid catalog resource or operations.');
  const seen = new Set(), products = [], unsupported = [];
  for (const operation of catalog.operations) {
    if (!safeId(operation.spider_id) || operation.value !== operation.spider_id || typeof operation.name !== 'string' || !operation.name.trim() || typeof operation.spider_name !== 'string' || !/^[A-Za-z0-9.-]+$/.test(operation.spider_name)) throw new Error('Invalid catalog product identity.');
    if (seen.has(operation.spider_id)) throw new Error('Invalid duplicate catalog identity.');
    seen.add(operation.spider_id);
    if (operation.product_type !== 'text' || operation.execution_path !== '/builder') {
      unsupported.push({ spider_id: operation.spider_id, product_type: operation.product_type, execution_path: operation.execution_path });
    }
  }
  for (const operation of catalog.operations.filter(item => item.product_type === 'text' && item.execution_path === '/builder')) {
    const query = new URLSearchParams({ spider_id: operation.spider_id, lang: 'en' });
    const schema = await request(profile.scraperParametersPath + '?' + query, 'schema');
    if (schema.resource !== 'web_scraper' || schema.spider_id !== operation.spider_id || schema.spider_name !== operation.spider_name || schema.product_type !== 'text' || schema.execution_path !== '/builder' || !Array.isArray(schema.parameters)) throw new Error('Invalid schema product identity.');
    if (!Array.isArray(schema.validation_rules) || schema.validation_rules.length || !Array.isArray(schema.general_parameters) || schema.general_parameters.length) throw new Error('Unsupported schema constraints.');
    const keys = new Set();
    for (const field of schema.parameters) {
      if (!safeName(field.key) || keys.has(field.key) || !types.has(field.type) || typeof field.required !== 'boolean') throw new Error('Invalid schema field.');
      if (field.type === 'options' && (!Array.isArray(field.options) || !field.options.length || field.options.some(option => typeof option.label !== 'string' || !['string','number','boolean'].includes(typeof option.value)))) throw new Error('Invalid schema options.');
      keys.add(field.key);
    }
    products.push({ spider_id: operation.spider_id, name: operation.name, domain: operation.spider_name, fields: schema.parameters.map(field => ({ name: field.key, type: field.type, required: field.required, optionCount: field.options?.length || 0 })) });
  }
  return { capturedAt: new Date().toISOString(), environment, endpoint: profile.apiOrigin + profile.sdkOperationsPath, discoveryValidated: true, platformValidated: false, submissions: 0, products, unsupported };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const report = await checkScraperCatalog({ environment: process.argv[2] || 'test' });
    if (process.argv.includes('--record')) await writeFile(new URL(`../docs/evidence/scraper-catalog-${report.environment}.json`, import.meta.url), JSON.stringify(report, null, 2) + '\n');
    console.log(JSON.stringify(report, null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
