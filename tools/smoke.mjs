import { pathToFileURL } from 'node:url';
import { loadProfile } from './profiles.mjs';
import { loadCatalog } from './schema.mjs';
import { loadRuntime } from './runtime.mjs';

export async function runSmoke({ environment, apiKey, query, taskId, allowBillable = false, fetcher = fetch }) {
  const profile = loadProfile(environment);
  if (!apiKey || /\s/.test(apiKey)) throw new Error('Provide a valid environment-specific API key.');
  if (query && !allowBillable) throw new Error('Billable search requires explicit enablement.');
  const functions = await loadRuntime();
  const request = async (url, method, headers, fields, timeout = 40000) => {
    let response;
    try {
      response = await fetcher(url, { method, headers, redirect: 'error', signal: AbortSignal.timeout(timeout), ...(fields ? { body: new URLSearchParams(fields) } : {}) });
    } catch {
      throw new Error('The service request failed. No automatic retry was attempted.');
    }
    const body = functions.tdJson(await response.text());
    if (!response.ok) throw new Error(functions.tdMessage(response.status, body, 'read', taskId || ''));
    return body;
  };
  if (query) {
    const { engines } = await loadCatalog();
    const schema = engines.find(engine => engine.id === 'google');
    const parameters = functions.tdSerp({ q: query }, schema, '{"num":1}');
    const body = await request(profile.scraperOrigin + profile.serpPath, 'POST', { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/x-www-form-urlencoded', platform: 'make', Origin: 'make', 'api-source': 'sdk' }, parameters, 120000);
    const result = functions.tdSerpResult(body, schema, parameters, apiKey);
    return { environment, check: 'serp', successful: true, engine: result.engine, task_id: result.task_id || null, platformValidated: false };
  }
  if (taskId) {
    functions.tdTaskId(taskId);
    const body = await request(profile.apiOrigin + profile.taskStatusPath, 'POST', { sign: apiKey, 'Content-Type': 'application/x-www-form-urlencoded' }, { tasks_ids: taskId, api_source: 'sdk', source_platform: 'make' });
    return { environment, check: 'task-status', ...functions.tdStatus(body, taskId), platformValidated: false };
  }
  const day = new Date().toISOString().slice(0, 10);
  const queryString = new URLSearchParams({ start_date: day, end_date: day, timezone: 'UTC' });
  const body = await request(`${profile.apiOrigin}${profile.connectionCheckPath}?${queryString}`, 'GET', { Authorization: `Bearer ${apiKey}` });
  if (!body || body.code !== 0) throw new Error(functions.tdMessage(200, body, 'read', ''));
  return { environment, check: 'connection', successful: true, platformValidated: false };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const environment = process.argv[2];
  const keyName = environment === 'test' ? 'THORDATA_TEST_API_KEY' : 'THORDATA_PRODUCTION_API_KEY';
  try {
    const args = process.argv.slice(3);
    const option = name => args.includes(name) ? args[args.indexOf(name) + 1] : undefined;
    const report = await runSmoke({ environment, apiKey: process.env[keyName], query: option('--query'), taskId: option('--task-id'), allowBillable: args.includes('--allow-billable') });
    console.log(JSON.stringify(report, null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
