import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const root = new URL('../', import.meta.url);
const sourceFiles = ['schemas/serp.schema.json', 'schemas/web-scraper.schema.json', 'schemas/labels.en.json'];
const catalogFiles = ['src/catalog/engines.json', 'src/catalog/scrapers.json'];
const lockedFiles = [...sourceFiles, ...catalogFiles];
const sourceProvenance = {
  'schemas/serp.schema.json': '../n8n/n8n-nodes-thordata/nodes/Thordata/serp-schema.snapshot.json',
  'schemas/web-scraper.schema.json': '../n8n/n8n-nodes-thordata/nodes/Thordata/web-scraper-schema.snapshot.json',
};

export const SUPPORTED_ENGINE_IDS = Object.freeze([
  'google', 'google_ai_mode', 'google_web', 'google_shopping', 'google_local',
  'google_videos', 'google_news', 'google_flights', 'google_images', 'google_lens',
  'google_trends', 'google_hotels', 'google_play', 'google_play_product',
  'google_play_games', 'google_play_movies', 'google_play_books', 'google_jobs',
  'google_scholar', 'google_scholar_cite', 'google_scholar_author', 'google_maps',
  'google_finance', 'google_finance_markets', 'google_patents', 'google_patents_details',
  'bing', 'bing_images', 'bing_videos', 'bing_news', 'bing_maps', 'bing_shopping',
  'yandex', 'duckduckgo',
]);

export const SUPPORTED_SCRAPER_IDS = Object.freeze([
  'linkedin_company_information_by-url', 'linkedin_job_listings_information_by-job-url',
  'youtube_video-post_by-keyword', 'youtube_video-post_by-explore',
  'facebook_profile_by-profiles-url', 'twitter_profile_by-profileurl',
  'amazon_product_by-category-url',
]);

const scraperDomains = Object.freeze({
  'linkedin_company_information_by-url': 'linkedin.com',
  'linkedin_job_listings_information_by-job-url': 'linkedin.com',
  'youtube_video-post_by-keyword': 'youtube.com',
  'youtube_video-post_by-explore': 'youtube.com',
  'facebook_profile_by-profiles-url': 'facebook.com',
  'twitter_profile_by-profileurl': 'x.com',
  'amazon_product_by-category-url': 'amazon.com',
});

const makeTypes = Object.freeze({ string: 'text', number: 'number', boolean: 'boolean', options: 'select', array: 'array', object: 'text' });
const own = (object, key) => Object.hasOwn(object, key);
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const jsonText = (value) => JSON.stringify(value, null, 2) + '\n';
// Digests are computed over LF-normalized UTF-8 text. `.gitattributes` pins the
// locked files to LF, but a working copy materialized before that attribute
// existed keeps its CRLF files until they are re-checked out; normalizing here
// keeps the schema lock valid for both layouts instead of failing the release
// gates on a line-ending difference alone.
export const normalizeEol = (text) => String(text).replaceAll('\r\n', '\n');
export const lockedDigest = (bytes) => createHash('sha256').update(Buffer.from(normalizeEol(Buffer.from(bytes).toString('utf8')), 'utf8')).digest('hex');
const digest = lockedDigest;
const readJson = async (path) => JSON.parse(await readFile(new URL(path, root), 'utf8'));

function text(value, context) {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`Invalid ${context}.`);
  return value;
}

function authoredText(value, context) {
  text(value, context);
  if (/\p{Script=Han}/u.test(value)) throw new Error(`English overlay required for ${context}.`);
  return value;
}

function envelope(value, context, resource) {
  if (!isObject(value) || value.code !== 0 || !isObject(value.data) || (resource && value.data.resource !== resource)) {
    throw new Error(`Incompatible ${context} schema envelope.`);
  }
  if (value.data.schema_version !== '1') throw new Error(`Unsupported ${context} schema version.`);
  return value.data;
}

function supportedMap(entries, allowedIds, key, kind) {
  if (!Array.isArray(entries)) throw new Error(`Invalid ${kind} collection.`);
  const byId = new Map();
  for (const entry of entries) {
    if (!isObject(entry) || !allowedIds.includes(entry[key])) throw new Error(`Unsupported ${kind} in schema.`);
    if (byId.has(entry[key])) throw new Error(`Duplicate ${kind} in schema.`);
    byId.set(entry[key], entry);
  }
  if (byId.size !== allowedIds.length) throw new Error(`Missing ${kind} in schema.`);
  return byId;
}

function defaultIsValid(value, field) {
  if (value === null || value === undefined) return false;
  if (field.integer && (!Number.isSafeInteger(Number(value)) || Number(value) < field.min || value === '')) return false;
  if (field.type === 'string') return typeof value === 'string';
  if (field.type === 'number') return typeof value === 'number' && Number.isFinite(value);
  if (field.type === 'boolean') return typeof value === 'boolean';
  if (field.type === 'options') return field.options.some((option) => option.value === value);
  if (field.type === 'array') return Array.isArray(value) && (!field.options || value.every((item) => field.options.some((option) => option.value === item)));
  if (field.type === 'object') return isObject(value);
  return false;
}

function normalizeField(source, overlay = {}) {
  if (!isObject(source) || !own(makeTypes, source.type)) throw new Error('Unsupported schema field type.');
  const name = text(source.key, 'field name');
  if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(name) || ['constructor', 'prototype'].includes(name)) throw new Error('Unsafe schema field name.');
  if (typeof source.required !== 'boolean') throw new Error('Invalid required field flag.');
  if (source.visible !== undefined && typeof source.visible !== 'boolean') throw new Error('Invalid field visibility.');
  const field = {
    name,
    label: authoredText(overlay.label ?? source.label, 'field label'),
    type: source.type,
    makeType: overlay.makeType ?? makeTypes[source.type],
    required: source.required,
    visible: source.visible ?? true,
  };
  if (source.options !== undefined && !Array.isArray(source.options)) throw new Error('Invalid field options.');
  if (source.options?.length) {
    const values = new Set();
    field.options = source.options.map((option) => {
      if (!isObject(option) || !['string', 'number', 'boolean'].includes(typeof option.value)) throw new Error('Invalid option value.');
      const identity = JSON.stringify(option.value);
      if (values.has(identity)) throw new Error('Duplicate field option.');
      values.add(identity);
      return { label: authoredText(overlay.option_labels?.[option.value] ?? option.label, 'option label'), value: option.value };
    });
  }
  if (field.type === 'options' && !field.options) throw new Error('Missing select field options.');
  if (field.type === 'array') {
    field.encoding = 'json';
    if (field.options) {
      field.makeType = 'select';
      field.multiple = true;
    }
    if (['cr', 'lr'].includes(name)) {
      field.separator = '|';
      field.encoding = 'joined';
    }
  }
  if (field.type === 'object') field.encoding = 'json';
  for (const key of ['description', 'placeholder']) {
    const value = overlay[key] ?? source[key];
    if (value !== undefined && value !== '') field[key] = authoredText(value, `field ${key}`);
  }
  for (const key of ['format', 'min', 'integer']) {
    if (own(overlay, key)) field[key] = overlay[key];
  }
  if (source.show_when) {
    const condition = source.show_when;
    if (!isObject(condition) || condition.operator !== 'equals' || !Array.isArray(condition.values)) throw new Error('Unsupported field visibility condition.');
    field.show_when = { field: text(condition.field, 'condition field'), operator: condition.operator, values: structuredClone(condition.values) };
  }
  if (!overlay.omit_default && defaultIsValid(source.default_value, field)) field.default = structuredClone(source.default_value);
  return field;
}

function normalizeFields(sources, overlays = {}) {
  if (!Array.isArray(sources)) throw new Error('Invalid schema fields.');
  const names = new Set();
  const fields = sources.map((source) => {
    const field = normalizeField(source, overlays[source.key]);
    if (names.has(field.name)) throw new Error('Duplicate schema field.');
    names.add(field.name);
    return field;
  });
  return fields.filter((field) => field.visible);
}

function validationRules(source = [], availableFields) {
  if (!Array.isArray(source)) throw new Error('Invalid schema validation rules.');
  return source.map((rule) => {
    if (!isObject(rule) || !['required_any_of', 'mutually_exclusive'].includes(rule.type) || !Array.isArray(rule.fields) || rule.fields.length < 2 || !rule.fields.every((name) => availableFields.includes(name))) {
      throw new Error('Unsupported schema validation rule.');
    }
    return { type: rule.type, fields: [...rule.fields] };
  });
}

export function normalizeSchemas(serpSnapshot, scraperSnapshot, overlays = {}) {
  const serp = envelope(serpSnapshot, 'SERP');
  if (!Array.isArray(serp.categories) || serp.categories.some((category) => !Array.isArray(category.engines))) throw new Error('Invalid SERP categories.');
  const rawEngines = serp.categories.flatMap((category) => category.engines.map((entry) => ({ ...entry, categoryLabel: category.name })));
  const engineMap = supportedMap(rawEngines, SUPPORTED_ENGINE_IDS, 'key', 'engine');
  const operations = envelope(scraperSnapshot?.operations, 'scraper operations', 'web_scraper');
  const scraperMap = supportedMap(operations.operations, SUPPORTED_SCRAPER_IDS, 'spider_id', 'scraper');
  if (!isObject(scraperSnapshot.parameters)) throw new Error('Missing scraper parameters.');
  supportedMap(Object.keys(scraperSnapshot.parameters).map((id) => ({ id })), SUPPORTED_SCRAPER_IDS, 'id', 'scraper parameters');

  const engines = SUPPORTED_ENGINE_IDS.map((id) => {
    const source = engineMap.get(id);
    const overlay = overlays.engines?.[id] ?? {};
    if (!Array.isArray(source.groups) || source.groups.some((group) => !Array.isArray(group.fields))) throw new Error('Invalid engine field groups.');
    const rawFields = source.groups.flatMap((group) => group.fields);
    const fields = normalizeFields(rawFields, overlay.fields);
    const queryField = source.query_field ?? null;
    if (queryField !== null && !fields.some((field) => field.name === queryField)) throw new Error('Invalid engine query field.');
    return {
      id,
      label: authoredText(overlay.label ?? `${source.categoryLabel} ${source.name}`, 'engine label'),
      query_field: queryField,
      fields,
      validation_rules: validationRules(source.validation_rules, rawFields.map((field) => field.key)),
    };
  });

  const scrapers = SUPPORTED_SCRAPER_IDS.map((id) => {
    const operation = scraperMap.get(id);
    const source = envelope(scraperSnapshot.parameters[id], 'scraper parameters', 'web_scraper');
    if (source.spider_id !== id || operation.value !== id || operation.spider_name !== scraperDomains[id] || source.spider_name !== scraperDomains[id] || operation.execution_path !== '/builder' || source.execution_path !== '/builder') {
      throw new Error('Incompatible scraper operation identity.');
    }
    const overlay = overlays.scrapers?.[id] ?? {};
    if (!Array.isArray(source.parameters) || !Array.isArray(source.general_parameters) || source.general_parameters.length > 0) throw new Error('Unsupported scraper parameters.');
    const fields = normalizeFields(source.parameters, overlay.fields);
    const rules = validationRules(source.validation_rules, source.parameters.map((field) => field.key));
    const positiveFields = fields.filter((field) => field.integer && field.min === 1).map((field) => field.name);
    if (positiveFields.length) rules.push({ type: 'positive_integer', fields: positiveFields });
    return {
      id,
      label: authoredText(overlay.label ?? operation.name, 'scraper label'),
      domain: scraperDomains[id],
      fields,
      validation_rules: rules,
    };
  });
  return { engines, scrapers };
}

async function loadSources() {
  return Promise.all(sourceFiles.map(readJson));
}

async function createSchemaLock() {
  const files = await Promise.all(lockedFiles.map(async (path) => {
    const bytes = await readFile(new URL(path, root));
    return { path, sha256: digest(bytes), ...(sourceProvenance[path] ? { source: sourceProvenance[path], locale: 'en' } : {}) };
  }));
  return { version: 1, algorithm: 'sha256', schema_version: '1', engines: [...SUPPORTED_ENGINE_IDS], scrapers: [...SUPPORTED_SCRAPER_IDS], files };
}

export async function verifySchemaLock(expectedLock) {
  const lock = expectedLock ?? await readJson('schemas/schema-lock.json');
  if (JSON.stringify(lock) !== JSON.stringify(await createSchemaLock())) throw new Error('Schema lock mismatch. Review schema changes and regenerate the catalog.');
  return lock;
}

export async function loadCatalog() {
  await verifySchemaLock();
  const normalized = normalizeSchemas(...await loadSources());
  const [engines, scrapers] = await Promise.all(catalogFiles.map(readJson));
  if (JSON.stringify(normalized) !== JSON.stringify({ engines, scrapers })) throw new Error('Catalog differs from normalized schema sources.');
  return { engines, scrapers };
}

export async function writeCatalog() {
  const catalog = normalizeSchemas(...await loadSources());
  await writeFile(new URL(catalogFiles[0], root), jsonText(catalog.engines));
  await writeFile(new URL(catalogFiles[1], root), jsonText(catalog.scrapers));
  await writeFile(new URL('schemas/schema-lock.json', root), jsonText(await createSchemaLock()));
  return catalog;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const catalog = process.argv.includes('--write') ? await writeCatalog() : await loadCatalog();
  console.log(`Verified ${catalog.engines.length} engines and ${catalog.scrapers.length} scrapers from ${fileURLToPath(root)}.`);
}
