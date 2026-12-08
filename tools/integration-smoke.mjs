import { readFile, mkdir, writeFile, appendFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { loadProfile } from './profiles.mjs';
import { loadCatalog } from './schema.mjs';
import { loadRuntime } from './runtime.mjs';

const MAX_BYTES = 10 * 1024 * 1024;
const messages = new Map([
  ['The submission outcome is unknown.', 'submission_unknown'],
  ['Authentication failed.', 'authentication_failed'],
  ['This API key does not have access', 'permission_denied'],
  ['The account does not have enough credits', 'insufficient_balance'],
  ['The service rate limit was reached.', 'rate_limited'],
  ['The service returned an invalid download address.', 'download_url_invalid'],
  ['The result exceeds the supported response size.', 'response_too_large'],
]);

export function parseCredentialFile(text, labels) {
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const credentials = {};
  if (lines.length !== 2) throw new Error('Invalid environment credential file.');
  for (const line of lines) {
    const token = /([A-Za-z0-9_-]{32})$/.exec(line);
    const prefix = token ? line.slice(0, token.index).toLowerCase() : '';
    const environments = ['test', 'production'].filter(environment => labels[environment].some(label => prefix.includes(label.toLowerCase())));
    if (!token || environments.length !== 1 || credentials[environments[0]]) throw new Error('Invalid environment credential labels.');
    credentials[environments[0]] = token[1];
  }
  if (!credentials.test || !credentials.production || credentials.test === credentials.production) throw new Error('Invalid environment credential separation.');
  return credentials;
}

function safeError(error, stage) {
  if (error?.safeCode) return error.safeCode;
  for (const [prefix, code] of messages) if (error?.message?.startsWith(prefix)) return code;
  return stage === 'submit' ? 'submission_unknown' : 'protocol_error';
}

function failure(code) {
  return Object.assign(new Error(code), { safeCode: code });
}

async function boundedText(response) {
  const reader = response.body?.getReader();
  if (!reader) return '';
  const chunks = [];
  let bytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > MAX_BYTES) {
      await reader.cancel();
      throw failure('response_too_large');
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString('utf8');
}

export async function runIntegrationCheck({ environment, apiKey, operation, input, allowBillable = false, fetcher = fetch, maxWaitMs = 300000, pollMs = 5000, now = Date.now, wait = delay, onEvent = async () => {} }) {
  const profile = loadProfile(environment);
  if (!allowBillable) throw new Error('Billable checks require explicit enablement.');
  if (typeof apiKey !== 'string' || !apiKey || /\s/.test(apiKey)) throw new Error('Invalid environment credential.');
  if (!Number.isInteger(maxWaitMs) || maxWaitMs < 1 || maxWaitMs > 300000 || !Number.isInteger(pollMs) || pollMs < 1 || pollMs > 60000) throw new Error('Invalid bounded polling options.');
  const functions = await loadRuntime();
  const { engines, scrapers } = await loadCatalog();
  const isSearch = operation === 'google';
  const schema = (isSearch ? engines : scrapers).find(item => item.id === operation);
  if (!schema) throw new Error('Unsupported smoke operation.');
  const fields = isSearch ? functions.tdSerp(input, schema, JSON.stringify({ num: input.num })) : functions.tdScrape(input, schema, true);
  if (isSearch && String(fields.num) !== '1') throw new Error('Smoke search must request one result.');
  const started = now();
  const deadline = started + maxWaitMs;
  const report = { environment, operation, validation: 'direct_http_contract', platformValidated: false, request_count: 0, submissions: 0, status_requests: 0, classification: 'error' };
  let stage = isSearch ? 'serp' : 'submit';
  const snapshot = () => ({ ...report, elapsed_ms: Math.max(0, now() - started) });
  const request = async (url, method, headers, parameters, budget) => {
    const remaining = Math.min(budget, deadline - now());
    if (remaining <= 0) throw failure('deadline_exceeded');
    report.request_count++;
    let response;
    let text;
    try {
      response = await fetcher(url, { method, headers, redirect: 'error', signal: AbortSignal.timeout(remaining), ...(parameters ? { body: new URLSearchParams(parameters) } : {}) });
      text = await boundedText(response);
    } catch (error) {
      if (error.safeCode) throw error;
      throw failure(stage === 'submit' ? 'submission_unknown' : 'transport_error');
    }
    report.http_status = response.status;
    let body;
    try { body = JSON.parse(text); } catch { throw failure(stage === 'submit' ? 'submission_unknown' : 'protocol_error'); }
    const code = body && !Array.isArray(body) && typeof body === 'object' ? body.code ?? body.error_code ?? body.status_code : undefined;
    if (code !== undefined && /^-?\d{1,8}$/.test(String(code))) report.service_code = Number(code);
    if (!response.ok) throw new Error(functions.tdMessage(response.status, body, stage, ''));
    return body;
  };
  const formHeaders = { sign: apiKey, 'Content-Type': 'application/x-www-form-urlencoded' };
  const taskFields = taskId => ({ tasks_ids: taskId, api_source: 'sdk', source_platform: 'make' });
  try {
    if (isSearch) {
      const body = await request(profile.scraperOrigin + profile.serpPath, 'POST', { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/x-www-form-urlencoded', platform: 'make', Origin: 'make', 'api-source': 'sdk' }, fields, 120000);
      const result = functions.tdSerpResult(body, schema, fields, apiKey);
      const records = result.result.organic ?? result.result.organic_results;
      report.record_count = Array.isArray(records) ? records.length : null;
      report.classification = report.record_count === 0 ? 'empty' : 'success';
      if (result.task_id) report.task_id = result.task_id;
      return snapshot();
    }
    report.submissions++;
    const submitted = functions.tdSubmitted(await request(profile.scraperOrigin + profile.builderPath, 'POST', { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/x-www-form-urlencoded' }, fields, 40000), operation);
    report.task_id = submitted.task_id;
    report.task_status = submitted.status;
    await onEvent(snapshot());
    stage = 'status';
    while (now() < deadline) {
      report.status_requests++;
      const status = functions.tdStatus(await request(profile.apiOrigin + profile.taskStatusPath, 'POST', formHeaders, taskFields(report.task_id), 40000), report.task_id);
      report.task_status = status.status;
      if (status.status === 'Failed') throw failure('scrape_failed');
      if (status.status === 'Ready') break;
      await wait(Math.min(pollMs, Math.max(0, deadline - now())));
    }
    if (report.task_status !== 'Ready') {
      report.classification = 'not_ready';
      throw failure('task_not_ready');
    }
    stage = 'download_address';
    const download = functions.tdDownloadAddress(await request(profile.apiOrigin + profile.taskDownloadPath, 'POST', formHeaders, { tasks_id: report.task_id, type: 'json', api_source: 'sdk', source_platform: 'make' }, 40000), report.task_id, profile);
    stage = 'download';
    const result = functions.tdRecords(await request(download.url, 'GET', {}, null, 60000), report.task_id, apiKey, download.key, MAX_BYTES);
    report.record_count = result.record_count;
    report.error_record_count = result.records.filter(row => Boolean(row.error) || row.error_code != null && !['', '0', '200'].includes(String(row.error_code))).length;
    report.classification = result.record_count === 0 ? 'empty' : report.error_record_count === result.record_count ? 'record_errors' : report.error_record_count ? 'partial' : 'success';
    report.target_unavailable_count = result.records.filter(row => /not.found|does.not.exist|deleted|removed|unavailable/i.test(String(row.error ?? '')) || String(row.error_code) === '404').length;
  } catch (error) {
    report.error_code = safeError(error, stage);
    report.stage = stage;
  }
  return snapshot();
}

async function main() {
  const args = process.argv.slice(2);
  const option = name => args.includes(name) ? args[args.indexOf(name) + 1] : undefined;
  if (!args.includes('--allow-billable')) throw new Error('Billable checks require explicit enablement.');
  const environments = args[0] === 'both' ? ['test', 'production'] : [args[0]];
  environments.forEach(loadProfile);
  const labels = JSON.parse(await readFile(new URL('../tests/fixtures/unicode/credential-labels.json', import.meta.url), 'utf8'));
  const credentials = option('--credentials-file') ? parseCredentialFile(await readFile(option('--credentials-file'), 'utf8'), labels) : { test: process.env.THORDATA_TEST_API_KEY, production: process.env.THORDATA_PRODUCTION_API_KEY };
  const inputs = JSON.parse(await readFile(new URL('../tests/fixtures/protocol/minimal-live-inputs.json', import.meta.url), 'utf8'));
  const operations = option('--operation') ? [option('--operation')] : Object.keys(inputs);
  if (operations.some(operation => !inputs[operation])) throw new Error('Unsupported smoke operation.');
  const runId = new Date().toISOString().replaceAll(':', '-');
  const rawDirectory = new URL('../docs/evidence/raw/', import.meta.url);
  await mkdir(rawDirectory, { recursive: true });
  const journal = new URL(`api-smoke-${runId}.jsonl`, rawDirectory);
  const reports = [];
  await Promise.all(environments.map(async environment => {
    for (const operation of operations) {
      const report = await runIntegrationCheck({ environment, apiKey: credentials[environment], operation, input: inputs[operation], allowBillable: true, onEvent: async event => appendFile(journal, JSON.stringify({ event: 'submitted', ...event }) + '\n') });
      reports.push(report);
      await appendFile(journal, JSON.stringify({ event: 'completed', ...report }) + '\n');
      console.log(JSON.stringify(report));
    }
  }));
  const evidence = {
    capturedAt: new Date().toISOString(),
    validation: 'direct_http_contract',
    platformValidated: false,
    note: 'Direct HTTP requests use local reference serializers. This does not execute native Make IML. Task IDs are retained only in ignored local evidence.',
    parameters: { concurrency: environments.length, maxWaitMs: 300000, pollMs: 5000, maxResponseBytes: MAX_BYTES, automaticResubmission: false },
    publicInputs: 'tests/fixtures/protocol/minimal-live-inputs.json',
    jobSource: 'https://in.linkedin.com/jobs/view/senior-software-engineer-at-microsoft-4492041645',
    results: reports.map(({ task_id, ...report }) => report),
  };
  await writeFile(new URL('../docs/evidence/api-smoke.json', import.meta.url), JSON.stringify(evidence, null, 2) + '\n');
  if (reports.some(report => report.classification !== 'success')) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(() => { console.error('Integration smoke could not complete. Inspect the safe local journal before any new submission.'); process.exitCode = 1; });
}
