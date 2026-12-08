import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { loadProfile } from '../tools/profiles.mjs';
import { loadCatalog } from '../tools/schema.mjs';
import { generateApp } from '../tools/generate.mjs';
import { build } from '../tools/build.mjs';

const helpers = await import('../tools/native-iml.mjs').catch(() => ({}));
const parse = (files, path) => JSON.parse(files[path]);
const component = (files, id, code) => parse(files, parse(files, 'makecomapp.json').components.module[id].codeFiles[code]);
const app = (environment = 'test') => generateApp(loadProfile(environment));
const network = (communication) => [communication].flat().filter((request) => request.url);

test('native app has five modules and zero custom function dependencies', async () => {
  const files = await app();
  const manifest = parse(files, 'makecomapp.json');
  assert.deepEqual(manifest.components.function, {});
  assert.deepEqual(manifest.origins, []);
  assert.equal(Object.keys(manifest.components.module).length, 5);
  assert.ok(Object.keys(files).every((path) => !path.endsWith('.js') && !path.startsWith('functions/')));
  assert.doesNotMatch(JSON.stringify(files), /\btd[A-Z]\w*\(/);
  for (const module of Object.values(manifest.components.module)) {
    assert.equal(module.connection, 'apiKey');
    assert.deepEqual(parse(files, module.codeFiles.staticParams), []);
    for (const path of Object.values(module.codeFiles)) assert.ok(files[path]);
  }
});

test('all 34 engines retain static forms while scrapers use live RPCs and one generic branch', async () => {
  const files = await app();
  const catalog = await loadCatalog();
  for (const [id, selectorName, entries] of [['runSerpQuery', 'engine', catalog.engines]]) {
    const selector = component(files, id, 'mappableParams').find((field) => field.name === selectorName);
    assert.equal(selector.mappable, false);
    assert.deepEqual(selector.options.map((option) => option.value), entries.map((entry) => entry.id));
    const requests = network(component(files, id, 'communication'));
    assert.equal(requests.length, entries.length);
    for (const entry of entries) assert.ok(requests.some((request) => request.condition.includes(entry.id)));
  }
  const forms = component(files, 'runSerpQuery', 'mappableParams')[0].options;
  for (const form of forms) assert.ok(form.nested[0].spec.every((field) => !['engine', 'json', 'isjson'].includes(field.name)));
  assert.ok(forms.find((form) => form.value === 'google_play_product').nested[0].spec.some((field) => field.name === 'platform'));
  assert.equal(forms.find((form) => form.value === 'google_maps').nested[0].spec.find((field) => field.name === 'q').required, false);
  const scraper = component(files, 'createScrapingTask', 'mappableParams')[0];
  assert.equal(scraper.options.store, 'rpc://listScrapers');
  assert.deepEqual(scraper.options.nested[0].spec, ['rpc://scraperFields']);
  const common = parse(files, 'general/common.json');
  assert.equal(common.scrapers, undefined);
  assert.equal(common.nativeOptions.scrapers, undefined);
  assert.equal(common.scraperCatalog.mode, 'runtime');
  const manifest = parse(files, 'makecomapp.json');
  assert.deepEqual(Object.keys(manifest.components.rpc), ['listScrapers', 'scraperFields']);
  for (const rpc of Object.values(manifest.components.rpc)) {
    assert.equal(rpc.connection, 'apiKey');
    assert.deepEqual(Object.keys(rpc.codeFiles), ['communication', 'params']);
    assert.deepEqual(parse(files, rpc.codeFiles.params), []);
  }
  assert.deepEqual(network(component(files, 'createScrapingTask', 'communication')).map((request) => request.method), ['GET', 'GET', 'POST']);
  const dynamicSource = JSON.stringify([scraper, component(files, 'createScrapingTask', 'communication'), common.scraperCatalog]);
  for (const { id } of catalog.scrapers) assert.ok(!dynamicSource.includes(id));
});

test('engine branches validate before serialization and protect output controls', async () => {
  const files = await app();
  const steps = component(files, 'runSerpQuery', 'communication');
  for (const request of network(steps)) {
    assert.ok(steps.slice(0, steps.indexOf(request)).some((step) => !step.url && step.response?.valid));
    assert.equal(request.body.isjson, 1);
    assert.equal(request.body.json, '1');
    assert.equal(request.headers.platform, 'make');
    assert.equal(request.headers.Origin, 'make');
    assert.equal(request.headers['api-source'], 'sdk');
    assert.equal(request.type, 'urlencoded');
  }
  assert.match(JSON.stringify(steps), /omit\(temp\.extra/);
  assert.doesNotMatch(JSON.stringify(steps), /parseJSON\(parameters\.extra_parameters_json/);
  assert.match(JSON.stringify(steps), /base64/);
  assert.match(JSON.stringify(steps), /Encoded location must be provided/);
});

test('boolean-valued select options remain valid native inputs', async () => {
  const files = await app();
  const steps = component(files, 'runSerpQuery', 'communication');
  const checks = steps.filter((step) => step.condition?.includes('yandex') && step.response?.valid).map((step) => step.response.valid.condition).join(' ');
  assert.match(checks, /toString\(get\(temp\.input, "rstr"\)\)/);
  assert.doesNotMatch(checks, /substring\(createJSON\(get\(temp\.input, "rstr"\)\), 0, 1\)/);
});

test('native expressions remain bounded while option catalogs stay in common data', async () => {
  const files = await app();
  const lengths = [];
  function inspect(value) {
    if (typeof value === 'string' && value.startsWith('{{')) lengths.push(value.length);
    else if (value && typeof value === 'object') Object.values(value).forEach(inspect);
  }
  for (const [path, contents] of Object.entries(files)) if (path.endsWith('.json')) inspect(JSON.parse(contents));
  assert.ok(Math.max(...lengths) < 5000, 'Keep individual native expressions small enough to inspect.');
});

test('SERP task identity is captured before nested result envelopes are unwrapped', async () => {
  const files = await app();
  const steps = component(files, 'runSerpQuery', 'communication');
  const capture = steps.findIndex((step) => step.response?.temp?.taskId?.includes('temp.payload.task_id'));
  const unwrap = steps.findIndex((step) => step.response?.temp?.result);
  assert.ok(capture >= 0 && capture < unwrap);
  const output = steps.find((step) => step.response?.temp?.output)?.response.temp.output;
  assert.match(output.task_id, /temp\.taskId/);
});

test('result business codes are interpreted only when an envelope marker is present', async () => {
  const files = await app();
  const steps = component(files, 'getScrapingResults', 'communication');
  const check = steps.map((step) => step.response?.valid?.condition).find((value) => value?.includes('temp.parsed'));
  assert.ok(check?.includes("'msg'") && check.includes("'message'") && check.includes("'data'"));
  assert.match(check, /!\(/);
});

test('country arrays normalize and reject entries outside the locked country list', async () => {
  const files = await app();
  const steps = component(files, 'runSerpQuery', 'communication');
  for (const id of ['google', 'google_web']) {
    const checks = steps.filter((step) => step.condition === '{{parameters.engine == ' + JSON.stringify(id) + '}}' && step.response?.valid).map((step) => step.response.valid.condition);
    const check = checks.find((value) => value.includes('get(temp.input, "cr")'));
    assert.match(check, /remove\(split\(replace\(upper\(join/);
    assert.ok(check.includes('countryUS'));
    assert.ok(!check.includes('countryZZ'));
  }
});

test('Google num is an optional positive integer with no hidden default', async () => {
  const files = await app();
  const steps = component(files, 'runSerpQuery', 'communication').filter((step) => step.condition === '{{parameters.engine == "google"}}');
  const input = steps.find((step) => step.response?.temp?.input).response.temp.input;
  assert.ok(Object.hasOwn(input, 'num'));
  assert.match(input.num, /undefined\)\)/);
  const validation = steps.map((step) => step.response?.valid?.condition).find((value) => value?.includes('get(temp.input, "num")'));
  assert.ok(validation.includes('^[0-9]+$'));
  assert.ok(validation.includes('>= 1'));
  assert.ok(steps.some((step) => step.response?.valid?.condition?.includes('omit(temp.extra,') && step.response.valid.condition.includes('"num"')));
});

test('reviewed Google num remains supported if the schema omits it without extending other engines', async () => {
  const snapshot = JSON.parse(await readFile(new URL('../schemas/serp.schema.json', import.meta.url), 'utf8'));
  const google = snapshot.data.categories.flatMap((category) => category.engines).find((engine) => engine.key === 'google');
  for (const group of google.groups) group.fields = group.fields.filter((field) => field.key !== 'num');
  const communications = helpers.nativeCommunications(loadProfile('test'), await loadCatalog(), snapshot);
  const inputs = (id) => communications.runSerpQuery.find((step) => step.condition === '{{parameters.engine == ' + JSON.stringify(id) + '}}' && step.response?.temp?.input).response.temp.input;
  assert.ok(Object.hasOwn(inputs('google'), 'num'));
  assert.equal(Object.hasOwn(inputs('google_finance'), 'num'), false);
});

test('submission preserves upstream fields and explicit uncertainty errors', async () => {
  const files = await app();
  for (const request of network(component(files, 'createScrapingTask', 'communication')).filter((request) => request.method === 'POST')) {
    assert.equal(request.body.api_source, 'sdk');
    assert.equal(request.body.source_platform, 'make');
    assert.match(request.body.spider_parameters, /createJSON\(add\(emptyarray, parameters\.scraper_parameters\)\)/);
    assert.equal(request.body.file_name, "{{'{' + '{TasksID}' + '}'}}");
    assert.equal(request.response.error.type, 'DataError');
  }
  assert.match(JSON.stringify(component(files, 'createScrapingTask', 'communication')), /submission outcome is unknown/);
});

test('results validate readiness and address before a credential-free file request', async () => {
  const files = await app();
  const steps = component(files, 'getScrapingResults', 'communication');
  const requests = network(steps);
  assert.equal(requests.length, 3);
  assert.match(requests[0].url, /tasks-status$/);
  assert.match(requests[1].url, /tasks-download$/);
  assert.equal(requests[2].method, 'GET');
  assert.deepEqual(requests[2].headers, { Accept: 'application/json' });
  assert.equal(requests[2].url, '{{temp.download}}');
  assert.ok(requests[2].log.sanitize.includes('request.url'));
  const source = JSON.stringify(steps);
  assert.match(source, /map\(body\.data, 'status', 'task_id', parameters\.task_id\)/);
  assert.match(source, /length\(body\) <= common\.maxResultBytes/);
  assert.doesNotMatch(source, /toBinary/);
  assert.match(source, /The task is still running/);
  assert.match(source, /invalid download address/);
  assert.match(source, /join\(split\(/);
  assert.equal(parse(files, 'general/base.iml.json').headers, undefined);
});

test('download URL grammar rejects other origins, duplicate keys and unsafe syntax', () => {
  assert.equal(typeof helpers.downloadPattern, 'function');
  const profile = loadProfile('test');
  const pattern = new RegExp(helpers.downloadPattern(profile));
  const prefix = profile.scraperOrigin + profile.downloadPath;
  for (const suffix of ['?task_id=task-1&type=json', '?api_key=abc%2F123&task_id=task-1&type=json', '?type=json&task_id=task-1&api_key=abc']) assert.match(prefix + suffix, pattern);
  for (const suffix of ['?task_id=task-1&type=json&type=json', '?task_id=task-1&type=json&unexpected=1', '?task_id=task-1&type=csv', '?task_id=task-1&type=json#fragment', '?task_id=../task-1&type=json', '?task_id=task-1&type=json&api_key=%ZZ']) assert.doesNotMatch(prefix + suffix, pattern);
  assert.doesNotMatch(prefix.replace(profile.scraperOrigin, 'https://evil.example') + '?task_id=task-1&type=json', pattern);
});

test('requests disable redirects and repeats and retain profile isolation', async () => {
  for (const environment of ['test', 'production']) {
    const files = await app(environment);
    const manifest = parse(files, 'makecomapp.json');
    for (const item of [...Object.values(manifest.components.module), manifest.components.connection.apiKey]) for (const request of network(parse(files, item.codeFiles.communication))) {
      assert.equal(request.followRedirects, false);
      assert.equal(request.followAllRedirects, false);
      assert.equal(request.repeat, undefined);
      assert.equal(request.timeout, undefined);
      assert.equal(request.response.error.type, 'DataError');
      if (request.qs) assert.equal(typeof request.qs, 'object');
    }
    const text = JSON.stringify(files);
    if (environment === 'test') assert.doesNotMatch(text, /https:\/\/(api|scraperapi)\.thordata\.com/);
    else assert.doesNotMatch(text, /dev-test\.thordata\.com/);
    assert.equal(parse(files, 'general/common.json').maxResultBytes, 10485760);
  }
});

test('output interfaces keep full collections and the build is reproducible', async () => {
  const files = await app();
  assert.equal(component(files, 'runSerpQuery', 'interface').find((field) => field.name === 'result').type, 'collection');
  assert.equal(component(files, 'getScrapingResults', 'interface').find((field) => field.name === 'records').type, 'array');
  const first = await build('test');
  const manifest = await readFile(new URL('../build/test/app/makecomapp.json', import.meta.url), 'utf8');
  assert.equal(await build('test'), first);
  assert.equal(await readFile(new URL('../build/test/app/makecomapp.json', import.meta.url), 'utf8'), manifest);
  await assert.rejects(() => build('../production'), /Unknown environment/);
});
