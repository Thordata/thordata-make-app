import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const implementation = await import('../tools/integration-smoke.mjs').catch(() => ({}));
const inputs = JSON.parse(await readFile(new URL('fixtures/protocol/minimal-live-inputs.json', import.meta.url), 'utf8'));
const labels = JSON.parse(await readFile(new URL('fixtures/unicode/credential-labels.json', import.meta.url), 'utf8'));
const key = 'a'.repeat(32);
const downloadKey = 'b'.repeat(32);
const operation = 'linkedin_company_information_by-url';
const defaults = { environment: 'test', apiKey: key, operation, input: inputs[operation], allowBillable: true };
const json = value => new Response(JSON.stringify(value));
const ready = { code: 200, data: [{ task_id: 'task-1', status: 'Ready' }] };
const address = { code: 200, data: { tasks_ids: 'task-1', download: `http://serp-dev-test.thordata.com/download?task_id=task-1&type=json&api_key=${downloadKey}` } };
function run(options = {}) {
  assert.equal(typeof implementation.runIntegrationCheck, 'function');
  return implementation.runIntegrationCheck({ ...defaults, ...options });
}

test('credential parser identifies environment labels regardless of line order and rejects ambiguity', () => {
  assert.equal(typeof implementation.parseCredentialFile, 'function');
  const text = `${labels.production[1]} api token: ${downloadKey}\n${labels.test[1]} api token: ${key}`;
  assert.deepEqual(implementation.parseCredentialFile(text, labels), { production: downloadKey, test: key });
  assert.throws(() => implementation.parseCredentialFile(`test: ${key}\ntest: ${downloadKey}`, labels), /credential/i);
  assert.throws(() => implementation.parseCredentialFile(`unknown: ${key}\nproduction: ${downloadKey}`, labels), /credential/i);
});

test('billable opt-in and invalid fixed profile fail before any request', async () => {
  let calls = 0;
  const fetcher = async () => { calls++; return json({}); };
  await assert.rejects(() => run({ allowBillable: false, fetcher }), /billable/i);
  await assert.rejects(() => run({ environment: 'custom', fetcher }), /environment/i);
  assert.equal(calls, 0);
});

test('Google search sends exact environment path, one result and protected markers', async () => {
  for (const environment of ['test', 'production']) {
    const calls = [];
    const result = await run({ environment, operation: 'google', input: inputs.google, fetcher: async (url, options) => {
      calls.push({ url, options });
      return json({ code: 200, data: { organic: [{ title: 'NASA' }] } });
    } });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, environment === 'test' ? 'http://serp-dev-test.thordata.com/request_testasdadsa' : 'https://scraperapi.thordata.com/request');
    assert.equal(calls[0].options.headers.platform, 'make');
    assert.equal(calls[0].options.headers.Origin, 'make');
    assert.equal(calls[0].options.headers['api-source'], 'sdk');
    assert.equal(calls[0].options.body.get('num'), '1');
    assert.equal(calls[0].options.body.get('isjson'), '1');
    assert.equal(result.classification, 'success');
    assert.equal(result.record_count, 1);
    assert.equal(result.platformValidated, false);
  }
});

test('one submission polls matching status then downloads without inherited credentials or returned records', async () => {
  const calls = [];
  let clock = 0;
  const responses = [
    { code: 200, data: { task_id: 'task-1' } },
    { code: 200, data: [{ task_id: 'other', status: 'Failed' }, { task_id: 'task-1', status: 'Running' }] },
    ready, address, [{ title: 'NASA', secret: key }],
  ];
  const result = await run({ now: () => clock, wait: async ms => { clock += ms; }, fetcher: async (url, options) => {
    calls.push({ url, options });
    return json(responses.shift());
  } });
  assert.equal(calls.filter(call => call.url.endsWith('/builder')).length, 1);
  const submit = calls[0].options.body;
  assert.equal(calls[0].options.headers.Authorization, `Bearer ${key}`);
  assert.equal(calls[0].options.headers.sign, undefined);
  assert.equal(calls[1].options.headers.sign, key);
  assert.equal(calls[1].options.headers.Authorization, undefined);
  assert.equal(submit.get('spider_name'), 'linkedin.com');
  assert.deepEqual(JSON.parse(submit.get('spider_parameters')), [inputs[operation]]);
  assert.equal(submit.get('file_name'), '{{TasksID}}');
  assert.equal(submit.get('source_platform'), 'make');
  assert.equal(submit.get('api_source'), 'sdk');
  assert.equal(calls[4].options.method, 'GET');
  assert.deepEqual(calls[4].options.headers, {});
  assert.ok(calls.every(call => call.options.redirect === 'error'));
  assert.equal(result.record_count, 1);
  assert.equal(result.classification, 'success');
  assert.equal(result.status_requests, 2);
  assert.ok(!JSON.stringify(result).includes(key));
  assert.ok(!JSON.stringify(result).includes(downloadKey));
  assert.equal(result.records, undefined);
});

test('submission transport failure and malformed acknowledgement never resubmit', async () => {
  for (const fail of ['transport', 'malformed']) {
    let calls = 0;
    const result = await run({ fetcher: async () => {
      calls++;
      if (fail === 'transport') throw new Error(`private URL ${key}`);
      return json({ code: 200, data: {} });
    } });
    assert.equal(calls, 1);
    assert.equal(result.error_code, 'submission_unknown');
    assert.ok(!JSON.stringify(result).includes(key));
  }
});

test('running task stops at deadline while preserving its task id and one submission', async () => {
  let clock = 0;
  let calls = 0;
  const result = await run({ maxWaitMs: 10000, pollMs: 5000, now: () => clock, wait: async ms => { clock += ms; }, fetcher: async () => json(++calls === 1 ? { code: 200, data: { task_id: 'task-1' } } : { code: 200, data: [{ task_id: 'task-1', status: 'Running' }] }) });
  assert.equal(result.classification, 'not_ready');
  assert.equal(result.error_code, 'task_not_ready');
  assert.equal(result.task_id, 'task-1');
  assert.equal(result.submissions, 1);
  assert.equal(clock, 10000);
});

test('cross-environment download is rejected before any GET', async () => {
  const responses = [{ code: 200, data: { task_id: 'task-1' } }, ready, { code: 200, data: { tasks_ids: 'task-1', download: 'https://scraperapi.thordata.com/download?task_id=task-1&type=json' } }];
  let gets = 0;
  const result = await run({ fetcher: async (url, options) => { if (options.method === 'GET') gets++; return json(responses.shift()); } });
  assert.equal(gets, 0);
  assert.equal(result.error_code, 'download_url_invalid');
});

test('record errors, empty results and failed tasks are distinguished from useful records', async () => {
  for (const [records, classification, count] of [[[], 'empty', 0], [[{ error: 'Target not found', error_code: '404' }], 'record_errors', 1], [[{ title: 'NASA' }, { error: 'Unavailable' }], 'partial', 2]]) {
    const responses = [{ code: 200, data: { task_id: 'task-1' } }, ready, address, records];
    const result = await run({ fetcher: async () => json(responses.shift()) });
    assert.equal(result.classification, classification);
    assert.equal(result.record_count, count);
    assert.equal(result.error_record_count, records.filter(row => row.error).length);
  }
  const responses = [{ code: 200, data: { task_id: 'task-1' } }, { code: 200, data: [{ task_id: 'task-1', status: 'Failed' }] }];
  const result = await run({ fetcher: async () => json(responses.shift()) });
  assert.equal(result.error_code, 'scrape_failed');
});

test('authentication errors expose only safe codes and no upstream prose', async () => {
  const result = await run({ fetcher: async () => json({ code: 10047, msg: key }) });
  assert.equal(result.error_code, 'authentication_failed');
  assert.equal(result.service_code, 10047);
  assert.ok(!JSON.stringify(result).includes(key));
});

test('all seven minimal scraper inputs keep fixed domains and limits in both environments', async () => {
  const domains = ['linkedin.com', 'linkedin.com', 'youtube.com', 'youtube.com', 'facebook.com', 'x.com', 'amazon.com'];
  for (const environment of ['test', 'production']) {
    let index = 0;
    for (const [operation, input] of Object.entries(inputs).filter(([id]) => id !== 'google')) {
      const calls = [];
      const result = await run({ environment, operation, input, fetcher: async (url, options) => {
        calls.push({ url, options });
        return json({ code: 402, msg: key });
      } });
      assert.equal(calls.length, 1);
      assert.equal(calls[0].url, environment === 'test' ? 'http://serp-dev-test.thordata.com/builder' : 'https://scraperapi.thordata.com/builder');
      const fields = calls[0].options.body;
      assert.equal(fields.get('spider_id'), operation);
      assert.equal(fields.get('spider_name'), domains[index++]);
      assert.equal(fields.get('spider_errors'), 'true');
      assert.equal(fields.get('api_source'), 'sdk');
      assert.equal(fields.get('source_platform'), 'make');
      const records = JSON.parse(fields.get('spider_parameters'));
      assert.equal(records.length, 1);
      for (const [name, value] of Object.entries(input)) assert.equal(String(records[0][name]), String(value));
      assert.equal(result.error_code, 'insufficient_balance');
      assert.equal(result.status_requests, 0);
    }
  }
});

test('ambiguous status rows fail without another submission or download request', async () => {
  const responses = [{ code: 200, data: { task_id: 'task-1' } }, { code: 200, data: [ready.data[0], ready.data[0]] }];
  let calls = 0;
  const result = await run({ fetcher: async () => { calls++; return json(responses.shift()); } });
  assert.equal(calls, 2);
  assert.equal(result.submissions, 1);
  assert.equal(result.error_code, 'protocol_error');
  assert.equal(result.stage, 'status');
});

test('response size limit fails explicitly and does not retry a submission', async () => {
  let calls = 0;
  const result = await run({ fetcher: async () => { calls++; return new Response('x'.repeat(10 * 1024 * 1024 + 1)); } });
  assert.equal(calls, 1);
  assert.equal(result.error_code, 'response_too_large');
});
