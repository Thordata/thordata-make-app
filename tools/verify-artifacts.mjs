import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import { readTextTree, checkLanguage } from './check-language.mjs';
import { loadProfile, validateProfile } from './profiles.mjs';
import { loadCatalog } from './schema.mjs';
import * as nativeHelpers from './native-iml.mjs';

const root = new URL('../', import.meta.url);
export const MODULE_IDS = Object.freeze(['createScrapingTask', 'getScrapingResults', 'getScrapingTask', 'makeApiCall', 'runSerpQuery']);
const RPC_IDS = Object.freeze(['listScrapers', 'scraperFields']);
const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);
const manifestValidator = ajv.compile(JSON.parse(await readFile(new URL('vendor/makecomapp.schema.json', import.meta.url), 'utf8')));
const equal = (left, right, message) => { try { assert.deepEqual(left, right); } catch { throw new Error(message); } };
const parse = (files, path) => {
  if (!Object.hasOwn(files, path)) throw new Error(`Missing referenced file: ${path}`);
  try { return JSON.parse(files[path]); } catch { throw new Error(`Invalid JSON: ${path}`); }
};

function safePath(path) {
  return typeof path === 'string' && !path.includes('\\') && !path.startsWith('/') && !path.includes(':') && !path.split('/').some((part) => !part || part === '.' || part === '..');
}

function inspectSecrets(value, path) {
  if (Array.isArray(value)) return value.forEach((entry) => inspectSecrets(entry, path));
  if (!value || typeof value !== 'object') return;
  for (const [key, entry] of Object.entries(value)) {
    if (/^(api[_-]?key|password|token|access_token|authorization|sign)$/i.test(key) && typeof entry === 'string' && entry && !entry.includes('{{')) {
      throw new Error(`Literal credential or secret in ${path}.`);
    }
    inspectSecrets(entry, path);
  }
}

function inspectRequests(value, path, profile) {
  const steps = [value].flat();
  for (const [index, request] of steps.entries()) {
    if (!request || typeof request !== 'object' || Array.isArray(request)) throw new Error(`Invalid communication step: ${path}`);
    if (['repeat', 'retry', 'retries'].some((key) => Object.hasOwn(request, key))) throw new Error(`Request repeat or retry is not permitted: ${path}`);
    if (!Object.hasOwn(request, 'url')) {
      if (Object.keys(request).some((key) => !['condition', 'response'].includes(key)) || !request.response || typeof request.response !== 'object' || Object.keys(request.response).some((key) => !['temp', 'valid', 'output'].includes(key)) || !['temp', 'valid', 'output'].some((key) => Object.hasOwn(request.response, key))) throw new Error(`Invalid requestless validation or staging block: ${path}`);
      if (request.response.valid && (typeof request.response.valid !== 'object' || typeof request.response.valid.condition !== 'string' || request.response.valid.type !== 'DataError' || typeof request.response.valid.message !== 'string')) throw new Error(`Invalid requestless guard: ${path}`);
      continue;
    }
    if (typeof request.url !== 'string' || !request.url) throw new Error(`Invalid request URL: ${path}`);
    if (request.followRedirects !== false || request.followAllRedirects !== false) throw new Error(`Request redirects must be disabled: ${path}`);
    if (!request.response?.valid || request.response?.error?.type !== 'DataError') throw new Error(`Missing HTTP response guard: ${path}`);
    if (path.startsWith('modules/') && !steps.slice(0, index).some((step) => !step.url && step.response?.valid && (!step.condition || step.condition === '{{true}}' || step.condition === request.condition))) throw new Error(`Missing preflight guard before HTTP request: ${path}`);
    const headers = Object.fromEntries(Object.entries(request.headers ?? {}).map(([key, content]) => [key.toLowerCase(), content]));
    const dynamicDownload = request.url === '{{temp.download}}';
    const publicDiscovery = [profile.apiOrigin + profile.sdkOperationsPath, profile.apiOrigin + profile.scraperParametersPath].includes(request.url);
    if (publicDiscovery) {
      if (headers.authorization || headers.sign || /(?:connection|parameters)\.apiKey/.test(JSON.stringify(request))) throw new Error(`Public discovery authentication must not send credentials: ${path}`);
      if (request.method !== 'GET' || Object.hasOwn(request, 'body')) throw new Error(`Public discovery must use GET without a body: ${path}`);
    } else if (dynamicDownload) {
      if (headers.authorization || headers.sign || request.method !== 'GET' || !request.condition?.includes('temp.download') || !request.condition?.includes('parameters.task_id')) throw new Error(`Invalid guarded download authentication: ${path}`);
    } else if (request.url.startsWith(profile.apiOrigin) && !request.url.endsWith(profile.connectionCheckPath)) {
      if (headers.sign !== '{{connection.apiKey}}' || headers.authorization) throw new Error(`Invalid task-family authentication: ${path}`);
    } else {
      const credential = path.startsWith('connections/') ? 'parameters.apiKey' : 'connection.apiKey';
      if (headers.authorization !== `Bearer {{${credential}}}` || headers.sign) throw new Error(`Invalid Bearer authentication: ${path}`);
    }
    if (request.url.includes('{{')) {
      if (!dynamicDownload && ![profile.apiOrigin, profile.scraperOrigin].some((origin) => request.url === origin + '{{parameters.path}}')) throw new Error(`Unapproved dynamic request URL: ${path}`);
    } else {
      let origin;
      try { origin = new URL(request.url).origin; } catch { throw new Error(`Invalid request URL: ${path}`); }
      if (![profile.apiOrigin, profile.scraperOrigin].includes(origin)) throw new Error(`Request profile origin mismatch: ${path}`);
    }
  }
}

function validateSelectedBranches(steps, selector, ids, url, label) {
  const requests = [steps].flat().filter((step) => step.url);
  equal(requests.length, ids.length, `${label} HTTP branch count mismatch.`);
  for (const [index, id] of ids.entries()) {
    const request = requests[index];
    if (request.url !== url || request.method !== 'POST' || request.condition !== `{{parameters.${selector} == ${JSON.stringify(id)}}}`) throw new Error(`${label} branch must select exactly one supported operation.`);
  }
}

function validateFormScope(files, manifest, module, selector, ids) {
  const fields = parse(files, manifest.components.module[module].codeFiles.mappableParams);
  const field = fields.find((entry) => entry.name === selector);
  if (!field || field.type !== 'select' || field.mappable !== false) throw new Error(`Missing fixed ${selector} selector.`);
  equal(field.options.map((option) => option.value), ids, `Form ${selector} catalog scope mismatch.`);
}

function validateCatalogFields(actual, catalog, kind) {
  for (const entry of catalog) {
    const value = actual[entry.id];
    if (value.id !== entry.id || (entry.domain ? value.domain !== entry.domain : value.query_field !== entry.query_field)) throw new Error(`${kind} catalog identity mismatch.`);
    equal(value.validation_rules, entry.validation_rules, `${kind} catalog validation rule mismatch.`);
    equal(value.fields.map((field) => field.name), entry.fields.map((field) => field.name), `${kind} catalog field scope mismatch.`);
    for (const field of entry.fields) {
      const compiled = value.fields.find((candidate) => candidate.name === field.name);
      for (const key of ['type', 'required', 'default', 'format', 'min', 'integer', 'separator', 'encoding', 'show_when']) {
        equal(compiled[key], field[key], `${kind} catalog field ${field.name}.${key} mismatch.`);
      }
      equal(compiled.options?.map((option) => option.value), field.options?.map((option) => option.value), `${kind} catalog field option mismatch.`);
    }
  }
}

async function validateDynamicScrapers(files, manifest, create, profile) {
  const { dynamicScraperRpcs, dynamicScraperSubmission, scraperSelector } = await import('./dynamic-scrapers.mjs');
  const fields = parse(files, manifest.components.module.createScrapingTask.codeFiles.mappableParams);
  equal(fields.find((field) => field.name === 'scraper'), scraperSelector(), 'Dynamic scraper selector scope mismatch.');
  const requests = [create].flat().filter((step) => step.url);
  equal(requests.map(({ method, url }) => ({ method, url })), [
    { method: 'GET', url: profile.apiOrigin + profile.sdkOperationsPath },
    { method: 'GET', url: profile.apiOrigin + profile.scraperParametersPath },
    { method: 'POST', url: profile.scraperOrigin + profile.builderPath },
  ], 'Submission discovery request order or billable branch count mismatch.');
  const [discovery, schema, submission] = requests;
  const requires = (condition, terms, message) => {
    if (typeof condition !== 'string' || !terms.every((term) => condition.includes(term))) throw new Error(message);
  };
  requires(discovery.response.valid?.condition, ["toString(body.code) == '0'", "body.data.resource == 'web_scraper_sdk'", "createJSON(map(body.data.operations, 'value')) == createJSON(map(body.data.operations, 'spider_id'))"], 'Submission catalog envelope or identity guard mismatch.');
  const selectionGuards = create.slice(create.indexOf(discovery) + 1, create.indexOf(schema)).filter((step) => !step.url).map((step) => step.response?.valid?.condition).filter(Boolean).join(' && ');
  requires(selectionGuards, ["length(map(temp.operations, 'value', 'value', parameters.scraper)) == 1", "length(map(temp.operations, 'spider_id', 'spider_id', parameters.scraper)) == 1", "temp.productType == 'text'", "temp.executionPath == '/builder'"], 'Submission selected catalog identity or product scope guard mismatch.');
  requires(schema.response.valid?.condition, ['body.data.spider_id == parameters.scraper', 'body.data.spider_name == temp.spiderName', 'body.data.product_id == temp.productId', 'body.data.scraper_id == temp.scraperId', "body.data.product_type == 'text'", "body.data.execution_path == '/builder'"], 'Submission schema identity or product scope guard mismatch.');
  equal(schema.qs, { spider_id: '{{parameters.scraper}}', lang: 'en' }, 'Submission schema request identity mismatch.');
  equal({ id: submission.body?.spider_id, domain: submission.body?.spider_name, source: submission.body?.api_source, platform: submission.body?.source_platform }, { id: '{{parameters.scraper}}', domain: '{{temp.spiderName}}', source: 'sdk', platform: 'make' }, 'Submission identity or protected body mismatch.');
  const expectedRpcs = dynamicScraperRpcs(profile);
  for (const [id, expected] of Object.entries(expectedRpcs)) {
    const rpc = manifest.components.rpc[id];
    const communication = parse(files, rpc.codeFiles.communication);
    const rpcRequests = [communication].flat().filter((step) => step.url);
    const expectedUrl = profile.apiOrigin + (id === 'listScrapers' ? profile.sdkOperationsPath : profile.scraperParametersPath);
    equal(rpcRequests.map(({ method, url }) => ({ method, url })), [{ method: 'GET', url: expectedUrl }], `RPC discovery request scope mismatch: ${id}`);
    equal(communication, expected.communication, `RPC catalog validation or field mapping drift: ${id}`);
    equal(parse(files, rpc.codeFiles.params), expected.params, `RPC parameter scope mismatch: ${id}`);
  }
  const expectedCreate = dynamicScraperSubmission(profile, nativeHelpers);
  equal(create, expectedCreate, 'Submission catalog identity, schema guard, or protected body drift.');
}

export async function verifyApp(files, environment) {
  const profile = loadProfile(environment);
  const manifest = parse(files, 'makecomapp.json');
  if (!manifestValidator(manifest)) throw new Error(`Invalid official manifest: ${ajv.errorsText(manifestValidator.errors)}`);
  if (manifest.fileVersion !== 1 || manifest.origins.length) throw new Error('Release manifest must use fileVersion 1 and have no private origin bindings.');
  equal(Object.keys(manifest.components.module).sort(), MODULE_IDS, 'Module scope must contain exactly five modules.');
  equal(Object.keys(manifest.components.connection), ['apiKey'], 'Connection scope must contain one API key connection.');
  if (Object.keys(manifest.components.function).length) throw new Error('Custom-function components are not permitted in the native-only release.');
  equal(Object.keys(manifest.components.rpc).sort(), RPC_IDS, 'RPC catalog scope mismatch.');
  for (const type of ['endpoint', 'webhook']) equal(Object.keys(manifest.components[type]), [], `Unexpected ${type} component.`);
  const references = new Set(['makecomapp.json']);
  const addReferences = (mapping) => {
    for (const path of Object.values(mapping)) {
      if (path === null) continue;
      if (!safePath(path)) throw new Error(`Unsafe component reference path: ${path}`);
      if (!Object.hasOwn(files, path)) throw new Error(`Missing component reference: ${path}`);
      references.add(path);
    }
  };
  addReferences(manifest.generalCodeFiles);
  for (const components of Object.values(manifest.components)) {
    for (const component of Object.values(components)) {
      if (!component) throw new Error('Incomplete component reference.');
      addReferences(component.codeFiles);
    }
  }
  const other = loadProfile(environment === 'test' ? 'production' : 'test');
  for (const [path, text] of Object.entries(files)) {
    if (!safePath(path) || !references.has(path)) throw new Error(`Unexpected or unreferenced app file: ${path}`);
    const errors = checkLanguage(text, path);
    if (errors.length) throw new Error(errors.join('\n'));
    for (const origin of [other.apiOrigin, other.scraperOrigin]) {
      if (text.includes(new URL(origin).hostname)) throw new Error(`Opposite environment host found in ${path}.`);
    }
    if (/fixture-secret-must-never-ship|-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(text)) throw new Error(`Secret fixture or private key found in ${path}.`);
    if (path.endsWith('.json')) inspectSecrets(parse(files, path), path);
    if (/\btd[A-Z][A-Za-z0-9_]*\s*\(/.test(text)) throw new Error(`Custom-function calls are not permitted in the native-only release: ${path}`);
  }
  const common = parse(files, manifest.generalCodeFiles.common);
  validateProfile(common.profile);
  equal(common.profile, profile, 'App profile environment mismatch.');
  const catalog = await loadCatalog();
  const engines = catalog.engines.map((entry) => entry.id);
  equal(Object.keys(common.engines), engines, 'Engine catalog scope mismatch.');
  if (Object.hasOwn(common, 'scrapers') || Object.hasOwn(common.nativeOptions ?? {}, 'scrapers')) throw new Error('Compiled fixed scraper catalogs are not permitted.');
  const scraperCatalog = { mode: 'runtime', endpoint: profile.apiOrigin + profile.sdkOperationsPath, productTypes: ['text'], executionPaths: ['/builder'], noFallback: true };
  equal(common.scraperCatalog, scraperCatalog, 'Runtime scraper catalog scope mismatch.');
  validateCatalogFields(common.engines, catalog.engines, 'Engine');
  validateFormScope(files, manifest, 'runSerpQuery', 'engine', engines);
  const communications = [manifest.components.connection.apiKey.codeFiles.communication];
  for (const [id, rpc] of Object.entries(manifest.components.rpc)) {
    if (rpc.connection !== 'apiKey' || rpc.altConnection) throw new Error(`RPC connection metadata mismatch: ${id}`);
    for (const key of ['communication', 'params']) if (!rpc.codeFiles[key]) throw new Error(`Missing RPC component reference: ${id}/${key}`);
    communications.push(rpc.codeFiles.communication);
  }
  for (const [id, module] of Object.entries(manifest.components.module)) {
    if (module.connection !== 'apiKey' || module.moduleType !== (id === 'makeApiCall' ? 'universal' : 'action')) throw new Error(`Module metadata mismatch: ${id}`);
    for (const key of ['communication', 'mappableParams', 'staticParams', 'interface']) {
      if (!module.codeFiles[key]) throw new Error(`Missing module component reference: ${id}/${key}`);
    }
    communications.push(module.codeFiles.communication);
  }
  for (const path of communications) inspectRequests(parse(files, path), path, profile);
  const serp = parse(files, manifest.components.module.runSerpQuery.codeFiles.communication);
  validateSelectedBranches(serp, 'engine', engines, profile.scraperOrigin + profile.serpPath, 'SERP');
  const create = parse(files, manifest.components.module.createScrapingTask.codeFiles.communication);
  await validateDynamicScrapers(files, manifest, create, profile);
  const connection = parse(files, manifest.components.connection.apiKey.codeFiles.communication);
  if (connection.url !== profile.apiOrigin + profile.connectionCheckPath || connection.method !== 'GET') throw new Error('Connection must use the read-only profile endpoint.');
  return { environment, modules: [...MODULE_IDS], engines, scraperCatalog, files: references.size, customFunctions: 0, platformValidated: false };
}

function parityText(text, environment) {
  const profile = loadProfile(environment);
  for (const [origin, replacement] of [[profile.apiOrigin, '<API_ORIGIN>'], [profile.scraperOrigin, '<SCRAPER_ORIGIN>']]) {
    let escaped = origin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replaceAll('/', '\\/');
    const candidates = [origin, escaped];
    for (let index = 0; index < 4; index += 1) {
      escaped = JSON.stringify(escaped).slice(1, -1);
      candidates.push(escaped);
    }
    for (const candidate of candidates.sort((left, right) => right.length - left.length)) text = text.replaceAll(candidate, replacement);
  }
  return text
    .replaceAll(profile.apiOrigin, '<API_ORIGIN>')
    .replaceAll(profile.scraperOrigin, '<SCRAPER_ORIGIN>')
    .replaceAll(profile.serpPath, '<SERP_PATH>')
    .replaceAll('Thordata Test API Key', '<CONNECTION_LABEL>')
    .replaceAll('Thordata API Key', '<CONNECTION_LABEL>')
    .replaceAll('Thordata Test', '<APP_LABEL>')
    .replaceAll('Thordata', '<APP_LABEL>')
    .replaceAll(profile.slug, '<APP_SLUG>')
    // Minified code files have no space after the colon, so match both layouts.
    .replaceAll(new RegExp(`"environment"\\s*:\\s*"${environment}"`, 'g'), '"environment": "<ENVIRONMENT>"');
}

export async function verifyParity(testFiles, productionFiles) {
  equal(Object.keys(testFiles).sort(), Object.keys(productionFiles).sort(), 'Application file parity mismatch.');
  for (const path of Object.keys(testFiles)) {
    if (path.endsWith('.md')) continue;
    equal(parityText(testFiles[path], 'test'), parityText(productionFiles[path], 'production'), `Application parity mismatch: ${path}`);
  }
  return true;
}

export async function verifyArtifacts({ archives = false, environment } = {}) {
  const environments = environment === undefined ? ['test', 'production'] : [loadProfile(environment).environment];
  const builds = await Promise.all(environments.map((selected) => readTextTree(new URL(`build/${selected}/app/`, root))));
  const reports = await Promise.all(builds.map((files, index) => verifyApp(files, environments[index])));
  if (environments.length === 2) await verifyParity(builds[0], builds[1]);
  if (archives) {
    execFileSync('python', ['tools/package.py', '--verify', ...(environment === undefined ? [] : ['--environment', environment])], { cwd: fileURLToPath(root), stdio: 'pipe', windowsHide: true });
    const release = JSON.parse(await readFile(new URL('config/release.json', root), 'utf8'));
    for (const environment of environments) {
      const directory = new URL(`dist/thordata-make-${environment}-${release.version}/`, root);
      const files = await readTextTree(directory);
      for (const [path, text] of Object.entries(files)) {
        const errors = checkLanguage(text, path);
        if (errors.length) throw new Error(errors.join('\n'));
      }
      const app = Object.fromEntries(Object.entries(files).filter(([path]) => path.startsWith('app/')).map(([path, text]) => [path.slice(4), text]));
      await verifyApp(app, environment);
    }
  }
  return reports;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const { values } = parseArgs({ options: { archives: { type: 'boolean', default: false }, environment: { type: 'string' } } });
  console.log(JSON.stringify(await verifyArtifacts(values)));
}
