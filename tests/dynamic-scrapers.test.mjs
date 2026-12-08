import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { loadProfile } from '../tools/profiles.mjs';

const dynamic = await import('../tools/dynamic-scrapers.mjs').catch(() => ({}));
const native = await import('../tools/native-iml.mjs');
const profile = loadProfile('test');
const operation = (id = 'new_product_by-keyword', extra = {}) => ({ value: id, spider_id: id, name: 'Keyword', spider_name: 'example.com', product_id: 25, scraper_id: 9, product_type: 'text', execution_path: '/builder', ...extra });
const envelope = (operations) => ({ code: 0, data: { schema_version: '1', resource: 'web_scraper_sdk', operations } });
const schema = (op, fields = [{ key: 'keyword', label: 'Keyword', type: 'string', required: true, options: [] }]) => ({ code: 0, data: { schema_version: '1', resource: 'web_scraper', ...op, parameters: fields.map((field) => ({ label: field.key, required: false, options: [], ...field })), general_parameters: [], validation_rules: [], warnings: [] } });

// Reference execution of the generated expressions for regression cases only.
// This deliberately does not claim to implement Make's native IML engine.
const funcs = {
  createJSON: JSON.stringify, parseJSON: JSON.parse, toString: String,
  substring: (value, start, end) => String(value).substring(start, end),
  length: (value) => value?.length ?? Object.keys(value || {}).length,
  keys: (value) => Object.keys(value || {}),
  get: (value, key) => String(key).split('.').reduce((item, part) => item?.[Array.isArray(item) ? Number(part) - 1 : part], value),
  first: (value) => value?.[0],
  map: (value, key, filter, choices) => (value || []).filter((item) => !filter || String(choices).split(',').includes(String(item[filter]))).map((item) => item[key]),
  toArray: (value) => Object.entries(value || {}).map(([key, value]) => ({ key, value })),
  contains: (value, item) => value.includes(item),
  join: (value, separator) => value.join(separator),
  merge: (...values) => values.flat(), distinct: (value) => [...new Set(value)],
  flatten: (values) => values.flat(),
  choose: (condition, left, right) => condition ? left : right,
  add: (value, ...items) => [...value, ...items],
  remove: (value, ...items) => value.filter((item) => !items.includes(item)),
  replace: (value, pattern, replacement) => {
    const delimiter = pattern.lastIndexOf('/');
    return String(value).replace(new RegExp(pattern.slice(1, delimiter), pattern.slice(delimiter + 1)), replacement);
  },
  ifempty: (value, fallback) => value === '' || value === null || value === undefined ? fallback : value,
};
const stringLiterals = /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g;
function imlRegexLiteral(literal) {
  const delimiter = literal[0];
  // Make retains regex backslashes. JSON/JavaScript string decoding here would
  // hide a doubled-backslash emitter bug that failed in the real native engine.
  const value = literal.slice(1, -1).replaceAll('\\' + delimiter, delimiter);
  return /^\/[\s\S]*\/[a-z]*$/.test(value) ? value : null;
}
function evaluate(value, scope) {
  if (typeof value !== 'string' || !value.startsWith('{{')) return value;
  const source = value.slice(2, -2).replace(/\bif\(/g, 'choose(').replace(stringLiterals, (literal) => {
    const regex = imlRegexLiteral(literal);
    return regex === null ? literal : JSON.stringify(regex);
  });
  return Function(...Object.keys(funcs), ...Object.keys(scope), `return (${source});`)(...Object.values(funcs), ...Object.values(scope));
}
function beforeSubmission(operations, fields, parameters = { scraper: 'new_product_by-keyword', scraper_parameters: { keyword: 'unicode input' }, include_errors: true }) {
  const flow = dynamic.dynamicScraperSubmission(profile, native);
  const scope = { parameters, temp: {}, body: undefined, statusCode: 200, emptyarray: [] };
  for (const step of flow) {
    if (step.method === 'POST') return { step, scope };
    if (step.url?.endsWith(profile.sdkOperationsPath)) scope.body = operations;
    if (step.url?.endsWith(profile.scraperParametersPath)) scope.body = fields;
    if (step.response?.valid) {
      const valid = step.response.valid.condition || step.response.valid;
      assert.equal(evaluate(valid, scope), true, step.response.valid.message || 'Response validation');
    }
    if (step.response?.temp) {
      const next = Object.fromEntries(Object.entries(step.response.temp).map(([key, value]) => [key, evaluate(value, scope)]));
      Object.assign(scope.temp, next);
    }
  }
  assert.fail('Expected exactly one submission request');
}

test('dynamic scraper generator exposes native selector, RPCs, and generic submission', () => {
  for (const name of ['scraperSelector', 'dynamicScraperRpcs', 'dynamicScraperSubmission']) assert.equal(typeof dynamic[name], 'function', name);
});

test('native regex strings retain exactly one IML escaping layer after JSON transport', () => {
  const source = dynamic.dynamicScraperRpcs(profile).listScrapers.communication.response.valid.condition;
  const transported = JSON.parse(JSON.stringify(source));
  const literals = [...transported.matchAll(stringLiterals)].map(([literal]) => [literal, imlRegexLiteral(literal)]).filter(([, value]) => value !== null);
  const numeric = literals.find(([, value]) => value.includes('[1-9]'));
  assert.ok(numeric, 'Expected the product ID array validation regex');
  const pattern = numeric[1].slice(1, numeric[1].lastIndexOf('/'));
  assert.doesNotThrow(() => new RegExp(pattern));
  assert.ok(new RegExp(pattern).test('[25,26]'));
  assert.ok(!new RegExp(pattern).test('["25"]'));
  assert.equal(numeric[0][0], "'", 'Native regex literals must use the single-quoted IML form verified on Make.');
});

test('selector keeps saved scenario names and uses documented nested RPC syntax', () => {
  const selector = dynamic.scraperSelector();
  assert.equal(selector.name, 'scraper');
  assert.equal(selector.mappable, false);
  assert.equal(selector.options.store, 'rpc://listScrapers');
  assert.equal(selector.options.nested[0].name, 'scraper_parameters');
  assert.deepEqual(selector.options.nested[0].spec, ['rpc://scraperFields']);
});

test('list RPC is public, ordered, empty-safe, and limited to compatible products', () => {
  const rpc = dynamic.dynamicScraperRpcs(profile).listScrapers;
  const request = rpc.communication;
  assert.equal(request.url, profile.apiOrigin + profile.sdkOperationsPath);
  assert.equal(request.method, 'GET');
  assert.deepEqual(request.headers, { Accept: 'application/json' });
  assert.match(request.response.output.label, /item.spider_name/);
  assert.match(request.response.iterate.condition, /product_type.*text/);
  assert.match(request.response.iterate.condition, /execution_path.*builder/);
  assert.doesNotMatch(JSON.stringify(request), /sort\(|reverse\(/);
  assert.equal(evaluate(request.response.valid.condition, { body: envelope([]), statusCode: 200 }), true);
});

test('RPC output limits follow the complete live arrays above 500 items without fixed caps', () => {
  const rpcs = dynamic.dynamicScraperRpcs(profile);
  for (const [id, key] of [['listScrapers', 'operations'], ['scraperFields', 'parameters']]) {
    const limit = rpcs[id].communication.response.limit;
    assert.equal(limit, '{{length(body.data.' + key + ')}}');
    for (const count of [0, 1, 7, 501, 1024]) {
      assert.equal(evaluate(limit, { body: { data: { [key]: Array.from({ length: count }, (_, index) => ({ value: index })) } } }), count);
    }
  }
});

test('list RPC rejects missing, null, or empty operation identity fields', () => {
  const validation = dynamic.dynamicScraperRpcs(profile).listScrapers.communication.response.valid.condition;
  for (const patch of [{ value: '', spider_id: '' }, { value: null, spider_id: null }, { spider_name: '' }, { spider_name: null }, { name: '' }, { name: null }, { product_id: null }, { product_id: 'not-an-id' }, { product_type: undefined }, { product_type: null }, { product_type: 'invalid' }, { execution_path: undefined }, { execution_path: null }, { execution_path: '/unexpected' }, { status: 2 }, { enabled: false }]) {
    assert.equal(evaluate(validation, { body: envelope([operation(undefined, { status: 1, enabled: true, ...patch })]), statusCode: 200 }), false, JSON.stringify(patch));
  }
});

test('native map retains missing optional state slots and valid SDK catalogs still pass', () => {
  const operations = [operation('first'), operation('second')];
  assert.equal(JSON.stringify(funcs.map(operations, 'status')), '[null,null]');
  assert.equal(JSON.stringify(funcs.map(operations, 'enabled')), '[null,null]');
  const validation = dynamic.dynamicScraperRpcs(profile).listScrapers.communication.response.valid.condition;
  assert.equal(evaluate(validation, { body: envelope(operations), statusCode: 200 }), true);
  assert.equal(evaluate(validation, { body: envelope([operation('first', { status: 1, enabled: true }), operation('second')]), statusCode: 200 }), true);
});

test('list RPC preserves server ordering and filters video/audio without fallback', () => {
  const request = dynamic.dynamicScraperRpcs(profile).listScrapers.communication;
  const operations = [operation('z_new'), operation('a_video', { product_type: 'video', execution_path: '/video_builder' }), operation('b_new'), operation('c_audio', { product_type: 'audio', execution_path: '/video_builder' })];
  const scope = { body: envelope(operations), statusCode: 200 };
  assert.equal(evaluate(request.response.valid.condition, scope), true);
  const output = evaluate(request.response.iterate.container, scope).filter((item) => evaluate(request.response.iterate.condition, { ...scope, item })).map((item) => evaluate(request.response.output.value, { ...scope, item }));
  assert.deepEqual(output, ['z_new', 'b_new']);
});

test('new scraper identifiers execute through one live list lookup, one schema lookup, one POST', () => {
  const op = operation();
  const { step, scope } = beforeSubmission(envelope([op]), schema(op));
  assert.equal(evaluate(step.body.spider_id, scope), op.value);
  assert.equal(evaluate(step.body.spider_name, scope), op.spider_name);
  assert.equal(step.body.spider_parameters, '{{createJSON(add(emptyarray, parameters.scraper_parameters))}}');
  assert.equal(step.body.api_source, 'sdk');
  assert.equal(step.body.source_platform, 'make');
  assert.equal(step.url, profile.scraperOrigin + '/builder');
  assert.equal(dynamic.dynamicScraperSubmission(profile, native).filter((step) => step.method === 'POST').length, 1);
});

test('submission preserves Unicode, quotes, newlines, booleans and numbers without conversion', async () => {
  const fixture = JSON.parse(await readFile(new URL('./fixtures/unicode/roundtrip.json', import.meta.url), 'utf8'));
  const op = operation();
  const input = { keyword: fixture.query + '\n' + fixture.records[0].description, count: 0, flag: false };
  const fields = [{ key: 'keyword', type: 'string', required: true }, { key: 'count', type: 'number' }, { key: 'flag', type: 'boolean' }];
  const { step, scope } = beforeSubmission(envelope([op]), schema(op, fields), { scraper: op.value, scraper_parameters: input, include_errors: true });
  assert.deepEqual(JSON.parse(evaluate(step.body.spider_parameters, scope)), [input]);
});

test('removed, duplicate, malformed and incompatible operations cannot reach Builder', () => {
  const op = operation();
  for (const operations of [[], [op, op], [operation('different')], [operation(undefined, { value: 'mismatch' })], [operation(undefined, { product_type: 'video', execution_path: '/video_builder' })], [operation(undefined, { spider_name: 'https://evil.example/path' })], [operation(undefined, { spider_id: '../unsafe' })]]) {
    assert.throws(() => beforeSubmission(envelope(operations), schema(op)));
  }
  for (const body of [{ code: 404 }, { code: 0, data: { operations: [] } }, envelope(null)]) assert.throws(() => beforeSubmission(body, schema(op)));
});

test('fresh schema identity and safe unique scalar fields are mandatory', () => {
  const op = operation();
  for (const patch of [{ spider_id: 'other' }, { spider_name: 'other.example' }, { product_id: 26 }, { product_type: 'video' }, { execution_path: '/video_builder' }, { schema_version: '2' }, { validation_rules: [{ type: 'required_any_of' }] }]) {
    const response = schema(op); Object.assign(response.data, patch);
    assert.throws(() => beforeSubmission(envelope([op]), response));
  }
  for (const fields of [[{ key: '__proto__', type: 'string' }], [{ key: 'api_key', type: 'string' }], [{ key: 'keyword', type: 'string' }, { key: 'keyword', type: 'number' }], [{ key: 'keyword', type: 'unsupported' }]]) assert.throws(() => beforeSubmission(envelope([op]), schema(op, fields)));
});

test('stale unknown, absent or empty required fields and wrong scalar types fail before Builder', () => {
  const op = operation();
  for (const input of [{}, { keyword: '' }, { keyword: null }, { keyword: 1 }, { keyword: 'query', stale: 'value' }, { keyword: 'query', api_key: 'secret' }]) assert.throws(() => beforeSubmission(envelope([op]), schema(op), { scraper: op.value, scraper_parameters: input, include_errors: true }));
  const fields = [{ key: 'keyword', type: 'string', required: true }, { key: 'count', type: 'number', required: true }, { key: 'flag', type: 'boolean', required: true }];
  beforeSubmission(envelope([op]), schema(op, fields), { scraper: op.value, scraper_parameters: { keyword: 'query', count: 0, flag: false }, include_errors: false });
  for (const patch of [{ count: '3' }, { flag: 'false' }, { count: null }, { flag: null }]) assert.throws(() => beforeSubmission(envelope([op]), schema(op, fields), { scraper: op.value, scraper_parameters: { keyword: 'query', count: 3, flag: false, ...patch }, include_errors: true }));
});

test('dynamic field RPC maps native scalar types, options and defaults from fresh English schema', () => {
  const request = dynamic.dynamicScraperRpcs(profile).scraperFields.communication;
  assert.equal(request.method, 'GET');
  assert.deepEqual(request.qs, { spider_id: '{{parameters.scraper}}', lang: 'en' });
  assert.deepEqual(request.headers, { Accept: 'application/json' });
  assert.equal(request.response.iterate, '{{body.data.parameters}}');
  assert.equal(request.response.output.name, '{{item.key}}');
  assert.match(request.response.output.type, /switch\(item.type/);
  assert.match(request.response.output.options, /item.options/);
});

test('schema metadata rejects nonboolean required flags, invalid labels and malformed options', () => {
  const op = operation();
  for (const patch of [{ required: 'true' }, { required: null }, { label: null }, { label: '' }, { options: 'wrong' }, { options: [null] }, { type: 'options', options: [{ label: 'Allowed' }] }, { type: 'options', options: [{ label: 'Allowed', value: {} }] }, { key: '' }]) {
    assert.throws(() => beforeSubmission(envelope([op]), schema(op, [{ key: 'keyword', type: 'string', required: true, ...patch }])));
  }
});

test('schema warning keys suppress invalid defaults but preserve false and zero', () => {
  const output = dynamic.dynamicScraperRpcs(profile).scraperFields.communication.response.output;
  for (const value of [false, 0, 'valid']) {
    const scope = { item: { key: 'field', default_value: value }, body: { data: { warnings: [] } }, emptyarray: [] };
    assert.equal(evaluate(output.default, scope), value);
    scope.body.data.warnings = [{ key: 'field', message: 'invalid default' }];
    assert.equal(evaluate(output.default, scope), undefined);
  }
});
