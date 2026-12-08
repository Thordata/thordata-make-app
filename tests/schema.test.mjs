import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { normalizeSchemas, loadCatalog, verifySchemaLock, lockedDigest } from '../tools/schema.mjs';

const readJson = async (path) => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));
const serp = await readJson('../schemas/serp.schema.json');
const scraper = await readJson('../schemas/web-scraper.schema.json');
const overlays = await readJson('../schemas/labels.en.json');
const normalize = (s = serp, w = scraper) => normalizeSchemas(s, w, overlays);
const engine = (catalog, id) => catalog.engines.find((entry) => entry.id === id);
const product = (catalog, id) => catalog.scrapers.find((entry) => entry.id === id);
const field = (entry, name) => entry.fields.find((value) => value.name === name);

test('normalizes exactly 34 supported engines and seven scraper operations', () => {
  const catalog = normalize();
  assert.equal(catalog.engines.length, 34);
  assert.equal(catalog.scrapers.length, 7);
  assert.equal(engine(catalog, 'google').label, 'Google Search');
  assert.equal(product(catalog, 'twitter_profile_by-profileurl').domain, 'x.com');
  assert.equal(product(catalog, 'youtube_video-post_by-keyword').label, 'YouTube Video Keyword');
});

test('filters hidden fields and defaults while preserving visible false and zero', () => {
  const catalog = normalize();
  assert.equal(field(engine(catalog, 'google'), 'device'), undefined);
  assert.equal(field(engine(catalog, 'google'), 'num'), undefined);
  assert.equal(field(engine(catalog, 'google'), 'start').default, 0);
  assert.equal(field(engine(catalog, 'google_web'), 'no_cache').default, false);
  assert.ok(catalog.engines.flatMap((entry) => entry.fields).every((entry) => entry.visible));
});

test('retains alternate query fields and structured validation groups', () => {
  const catalog = normalize();
  for (const [id, name] of Object.entries({ google_lens: 'url', google_flights: 'departure_id', google_scholar_author: 'author_id', google_play_product: 'product_id', yandex: 'text' })) {
    assert.equal(engine(catalog, id).query_field, name);
  }
  assert.deepEqual(engine(catalog, 'google_maps').validation_rules, [{ type: 'required_any_of', fields: ['q', 'place_id', 'data_cid'] }]);
  assert.deepEqual(engine(catalog, 'google_flights').validation_rules, [{ type: 'mutually_exclusive', fields: ['departure_token', 'booking_token'] }]);
  assert.deepEqual(field(engine(catalog, 'google_play_product'), 'season_id').show_when, { field: 'store', operator: 'equals', values: ['tv'] });
});

test('maps every supported field type without changing its serializer type', () => {
  const input = structuredClone(serp);
  input.data.categories[0].engines[0].groups[0].fields.push(
    { key: 'object_value', label: 'Object Value', type: 'object', visible: true, required: false },
    { key: 'array_value', label: 'Array Value', type: 'array', visible: true, required: false },
  );
  const catalog = normalize(input);
  const main = engine(catalog, 'google');
  const web = engine(catalog, 'google_web');
  for (const [entry, name, type, makeType] of [[main, 'q', 'string', 'text'], [main, 'start', 'number', 'number'], [main, 'gl', 'options', 'select'], [web, 'no_cache', 'boolean', 'boolean'], [web, 'cr', 'array', 'select'], [main, 'object_value', 'object', 'text'], [main, 'array_value', 'array', 'array']]) {
    assert.equal(field(entry, name).type, type);
    assert.equal(field(entry, name).makeType, makeType);
  }
  assert.equal(field(web, 'cr').multiple, true);
  assert.equal(field(web, 'cr').separator, '|');
  assert.equal(field(web, 'lr').separator, '|');
  assert.equal(field(main, 'object_value').encoding, 'json');
});

test('removes invalid post defaults and adds positive integer constraints', () => {
  const input = structuredClone(scraper);
  input.parameters['youtube_video-post_by-keyword'].data.parameters[1].default_value = 'all';
  const catalog = normalize(serp, input);
  const youtube = product(catalog, 'youtube_video-post_by-keyword');
  const posts = field(youtube, 'num_of_posts');
  assert.equal(Object.hasOwn(posts, 'default'), false);
  assert.equal(posts.required, false);
  assert.equal(posts.makeType, 'number');
  assert.equal(posts.min, 1);
  assert.equal(posts.integer, true);
  assert.deepEqual(youtube.validation_rules, [{ type: 'positive_integer', fields: ['num_of_posts'] }]);
  const amazon = product(catalog, 'amazon_product_by-category-url');
  assert.equal(field(amazon, 'page_turning').required, true);
  assert.equal(field(amazon, 'page_turning').min, 1);
  assert.equal(field(amazon, 'page_turning').integer, true);
  assert.equal(field(amazon, 'sort_by').default, 'Best Sellers');
});

test('keeps the upstream false spelling only as an option wire value', () => {
  const options = field(product(normalize(), 'youtube_video-post_by-explore'), 'all_tabs').options;
  assert.deepEqual(options, [{ label: 'True', value: 'true' }, { label: 'False', value: 'flase' }]);
});

test('rejects unsupported and duplicate engines or operations', () => {
  const unknownEngine = structuredClone(serp);
  unknownEngine.data.categories[0].engines.push({ ...unknownEngine.data.categories[0].engines[0], key: 'unreviewed_engine' });
  assert.throws(() => normalize(unknownEngine), /supported engine/);
  const duplicateEngine = structuredClone(serp);
  duplicateEngine.data.categories[0].engines.push(duplicateEngine.data.categories[0].engines[0]);
  assert.throws(() => normalize(duplicateEngine), /duplicate engine/i);
  const unknownScraper = structuredClone(scraper);
  unknownScraper.operations.data.operations[0].spider_id = 'unreviewed_scraper';
  assert.throws(() => normalize(serp, unknownScraper), /supported scraper/);
  const missingScraper = structuredClone(scraper);
  delete missingScraper.parameters['youtube_video-post_by-keyword'];
  assert.throws(() => normalize(serp, missingScraper), /missing scraper/i);
});

test('rejects incompatible envelopes, schema versions, fields, and rules', () => {
  const sdk = structuredClone(scraper);
  sdk.operations.data.resource = 'web_scraper_sdk';
  assert.throws(() => normalize(serp, sdk), /envelope/);
  assert.throws(() => normalize({ ...serp, code: 200 }), /envelope/);
  const version = structuredClone(serp);
  version.data.schema_version = '2';
  assert.throws(() => normalize(version), /schema version/);
  const invalidType = structuredClone(serp);
  invalidType.data.categories[0].engines[0].groups[0].fields[0].type = 'unreviewed';
  assert.throws(() => normalize(invalidType), /field type/);
  const invalidRule = structuredClone(serp);
  invalidRule.data.categories[0].engines[0].validation_rules = [{ type: 'unreviewed', fields: ['q'] }];
  assert.throws(() => normalize(invalidRule), /validation rule/);
});

test('does not mutate source snapshots and produces deterministic English catalogs', () => {
  const before = JSON.stringify([serp, scraper]);
  assert.equal(JSON.stringify(normalize()), JSON.stringify(normalize()));
  assert.equal(JSON.stringify([serp, scraper]), before);
  assert.doesNotMatch(JSON.stringify(normalize()), /\p{Script=Han}/u);
});

test('loads the checked-in catalogs with verifiable deterministic source hashes', async () => {
  const catalog = await loadCatalog();
  assert.deepEqual(catalog, normalize());
  assert.deepEqual(catalog.engines, await readJson('../src/catalog/engines.json'));
  assert.deepEqual(catalog.scrapers, await readJson('../src/catalog/scrapers.json'));
  const lock = await verifySchemaLock();
  assert.equal(lock.algorithm, 'sha256');
  assert.equal(lock.engines.length, 34);
  assert.equal(lock.scrapers.length, 7);
  for (const entry of lock.files) {
    const bytes = await readFile(new URL('../' + entry.path, import.meta.url));
    assert.equal(entry.sha256, lockedDigest(bytes));
  }
});

test('schema digests ignore CRLF so a pre-attribute checkout still verifies', () => {
  const crlf = Buffer.from('{\r\n  "a": 1\r\n}\r\n', 'utf8');
  const lf = Buffer.from('{\n  "a": 1\n}\n', 'utf8');
  assert.equal(lockedDigest(crlf), lockedDigest(lf));
  assert.notEqual(lockedDigest(lf), createHash('sha256').update(crlf).digest('hex'));
});

test('rejects changed source hashes and broadened supported sets in a schema lock', async () => {
  const lock = await verifySchemaLock();
  const changedHash = structuredClone(lock);
  changedHash.files[0].sha256 = '0'.repeat(64);
  await assert.rejects(() => verifySchemaLock(changedHash), /Schema lock mismatch/);
  const changedScope = structuredClone(lock);
  changedScope.engines.push('unreviewed_engine');
  await assert.rejects(() => verifySchemaLock(changedScope), /Schema lock mismatch/);
});
