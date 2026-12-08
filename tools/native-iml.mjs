// This file generates IML source. It does not interpret or execute IML locally.
import { dynamicScraperSubmission } from './dynamic-scrapers.mjs';
export const expression = (value) => '{{' + value + '}}';
// Make IML does not unescape backslash escapes inside double-quoted literals:
// `parseJSON("[\"google\"]")` reaches the runtime with the backslashes intact
// and fails with IMLError. Payloads that carry quotes or regex backslashes use
// single-quoted IML strings, where those characters stay literal.
const imlString = (value) => "'" + String(value).replace(/'/g, "\\'") + "'";
const quoted = (value) => JSON.stringify(value);
const list = (values) => `parseJSON(${imlString(JSON.stringify(values))})`;
const emptyObject = "parseJSON('{}')";
const present = (value) => `(${value} != undefined && ${value} != null && ${value} != '')`;
const object = (value) => `substring(createJSON(${value}), 0, 1) == '{'`;
const regex = (value, pattern, flags = '') => `replace(toString(${value}), ${imlString('/' + pattern.replaceAll('/', '\\/') + '/' + flags)}, '') == ''`;
export const validTask = (value) => `(${present(value)} && ${regex(value, '^[A-Za-z0-9_-]{1,200}$')})`;
const successfulHttp = 'statusCode >= 200 && statusCode < 300';
const invalidParameters = 'Invalid parameters. Check the required fields and allowed values.';
const protocolError = 'The service returned an unexpected response.';
const unknownSubmission = 'The submission outcome is unknown. Check your task list before submitting again.';
const protectedField = /^(engine|json|isjson|api[_-]?key|authorization|sign|token|access_token|host|baseurl|endpoint|origin|api[_-]source|source_platform|__proto__|constructor|prototype)$/i;

export function staticStep(temp = {}, condition = 'true') {
  return { condition: expression(condition), response: { temp, output: null } };
}

export function preflight(condition, message = invalidParameters, branch = 'true') {
  return { condition: expression(branch), response: { valid: { condition: expression(condition), message, type: 'DataError' }, output: null } };
}

export function message(submit = false) {
  const code = 'toString(ifempty(body.code, ifempty(body.error_code, ifempty(body.status_code, statusCode))))';
  return expression(`switch(${code}, '401', 'Authentication failed. Check your API key.', '10013', 'Authentication failed. Check your API key.', '10014', 'Authentication failed. Check your API key.', '10047', 'Authentication failed. Check your API key.', '10048', 'Authentication failed. Check your API key.', '403', 'This API key does not have access to the requested product.', '402', 'The account does not have enough credits for this operation.', '429', 'The service rate limit was reached.', ${quoted(submit ? unknownSubmission : protocolError)})`);
}

export function request(url, options = {}) {
  const { method = 'POST', body, headers = {}, condition = 'true', response = {}, submit = false, qs, type = 'urlencoded' } = options;
  return {
    condition: expression(condition), url, method, type,
    headers, ...(body !== undefined ? { body } : {}), ...(qs ? { qs } : {}),
    followRedirects: false, followAllRedirects: false,
    response: { type: 'json', valid: expression(successfulHttp), error: { type: 'DataError', message: message(submit) }, output: null, ...response },
    log: { sanitize: ['request.headers.authorization', 'request.headers.sign', 'request.url', 'request.qs', 'request.body', 'response.body'] },
  };
}

function escapedSecret(value) {
  return `substring(createJSON(${value}), 1, length(createJSON(${value})) - 1)`;
}

export function finish(payload, extraSecrets = []) {
  const secrets = [escapedSecret('connection.apiKey'), 'encodeURL(connection.apiKey)', ...extraSecrets];
  return [
    staticStep({ output: payload }),
    staticStep({ safeJSON: '{{createJSON(temp.output)}}' }),
    ...secrets.map((secret) => staticStep({ safeJSON: expression(`join(split(temp.safeJSON, ${secret}), '[redacted]')`) }, `${present(secret)} && length(${secret}) > 0`)),
    { response: { output: '{{parseJSON(temp.safeJSON)}}' } },
  ];
}

function unpack(value, target) {
  return [
    staticStep({ [target]: expression(value) }),
    staticStep({ [target]: expression(`parseJSON(temp.${target})`) }, `substring(createJSON(temp.${target}), 0, 1) == '"'`),
  ];
}

export function downloadPattern(profile) {
  const escape = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const task = 'task_id=[A-Za-z0-9_-]{1,200}';
  const type = 'type=json';
  const key = 'api_key=(?:[A-Za-z0-9._~+=-]|%[0-9A-Fa-f]{2})*';
  const orders = [[task, type], [type, task], [task, type, key], [task, key, type], [type, task, key], [type, key, task], [key, task, type], [key, type, task]];
  return '^' + escape(profile.scraperOrigin + profile.downloadPath) + '\\?(?:' + orders.map((parts) => parts.join('&')).join('|') + ')$';
}

function queryValue(url, key) {
  const query = `get(split(${url}, '?'), 2)`;
  return `get(split(get(split('&' + ${query}, ${quoted('&' + key + '=')}), 2), '&'), 1)`;
}

function hiddenFields(snapshot, id) {
  const engine = snapshot.data.categories.flatMap((category) => category.engines).find((item) => item.key === id);
  return engine.groups.flatMap((group) => group.fields).filter((field) => field.visible === false && !protectedField.test(field.key)).map((field) => ({
    name: field.key, type: field.key === 'location' ? 'string' : field.type, required: false,
    ...(field.key !== 'location' && field.options?.length ? { options: field.options } : {}),
  }));
}

export function nativeOptions(catalog, snapshot) {
  const options = (entries, includeHidden) => Object.fromEntries(entries.map((entry) => [entry.id,
    Object.fromEntries([...entry.fields, ...(includeHidden ? hiddenFields(snapshot, entry.id) : [])].filter((field) => field.options?.length).map((field) => [field.name, field.options.map((option) => String(option.value))])),
  ]));
  return { engines: options(catalog.engines, true) };
}

function inputValue(field, parameters, extra) {
  const base = `get(${parameters}, ${quoted(field.name)})`;
  const fallback = Object.hasOwn(field, 'default') ? typeof field.default === 'object' ? list(field.default) : quoted(field.default) : 'undefined';
  return extra ? `if(contains(keys(temp.extra), ${quoted(field.name)}), get(temp.extra, ${quoted(field.name)}), ifempty(${base}, ${fallback}))` : `ifempty(${base}, ${fallback})`;
}

function countryList(value) {
  return `replace(upper(join(${value}, '|')), '/(^|\\|)(COUNTRY)?([A-Z]{2})(?=\\||$)/g', '$1country$3')`;
}

function fieldCheck(field, value, optionsRef) {
  let check = 'true';
  if (field.type === 'array') {
    check = `substring(createJSON(${value}), 0, 1) == '['`;
    if (field.options?.length && field.name !== 'cr') check += ` && length(remove(${value}, ${field.options.map((option) => quoted(option.value)).join(', ')})) == 0`;
    if (field.name === 'cr') {
      const countries = [...new Set((field.options || []).map((option) => 'country' + String(option.value).replace(/^country/i, '').toUpperCase()))];
      if (!countries.length || countries.some((country) => !/^country[A-Z]{2}$/.test(country))) throw new Error('A locked country option list is required.');
      check += ` && (length(${value}) == 0 || length(remove(split(${countryList(value)}, '|'), ${countries.map(quoted).join(', ')})) == 0)`;
    }
  } else if (field.type === 'object') check = object(value);
  else if (field.type === 'boolean') check = `(${value} == true || ${value} == false)`;
  else if (field.type === 'number' || field.integer) {
    check = regex(value, field.integer ? '^[0-9]+$' : '^-?[0-9]+(?:\\.[0-9]+)?$');
    if (field.min !== undefined || field.integer) check += ` && parseNumber(toString(${value})) >= ${field.min ?? 1}`;
  } else if (field.options?.length) {
    check = `contains(${optionsRef}, toString(${value}))`;
  } else {
    check = `substring(createJSON(${value}), 0, 1) == '"'`;
    if (field.format === 'url' || ['url', 'job_url'].includes(field.name)) check += ` && ${regex(value, '^https?://[^\\s/@?#]+(?:[/?#][^\\s]*)?$')}`;
  }
  return `(!${present(value)} || (${check}))`;
}

function wireValue(field, value, rules) {
  let converted = value;
  if (field.type === 'array') {
    converted = `join(${value}, ${quoted(['cr', 'lr'].includes(field.name) ? '|' : ',')})`;
    if (field.name === 'cr') converted = countryList(value);
  } else if (field.type === 'object') converted = `createJSON(${value})`;
  else if (field.type === 'boolean') converted = `toString(${value})`;
  else if (field.type === 'number' || field.integer) converted = `parseNumber(toString(${value}))`;
  let condition = present(value);
  if (field.type === 'array') condition += ` && length(${value}) > 0`;
  if (rules.some((rule) => rule.type === 'mutually_exclusive' && rule.fields.includes(field.name))) condition += ` && ${value} != false && ${value} != 'false' && ${value} != '0' && ${value} != 'off'`;
  return expression(`if(${condition}, ${converted}, undefined)`);
}

function inputSteps(schema, fields, selector, parameters, extra = false) {
  const selected = `parameters.${selector} == ${quoted(schema.id)}`;
  const values = Object.fromEntries(fields.map((field) => [field.name, expression(inputValue(field, parameters, extra))]));
  const checks = fields.map((field) => fieldCheck(field, `get(temp.input, ${quoted(field.name)})`, `get(common.nativeOptions, ${quoted((selector === 'engine' ? 'engines' : 'scrapers') + '.' + schema.id + '.' + field.name)})`));
  const alternatives = schema.validation_rules.filter((rule) => rule.type === 'required_any_of').flatMap((rule) => rule.fields);
  for (const field of fields.filter((field) => field.required && !alternatives.includes(field.name))) checks.push(present(`get(temp.input, ${quoted(field.name)})`));
  for (const rule of schema.validation_rules) {
    if (rule.type === 'required_any_of') checks.push('(' + rule.fields.map((name) => present(`get(temp.input, ${quoted(name)})`)).join(' || ') + ')');
    if (rule.type === 'mutually_exclusive') checks.push('(' + rule.fields.map((name) => {
      const value = `get(temp.input, ${quoted(name)})`;
      return `if(${present(value)} && ${value} != false && ${value} != 'false' && ${value} != '0' && ${value} != 'off', 1, 0)`;
    }).join(' + ') + ') <= 1');
  }
  if (extra) checks.unshift(`length(keys(omit(temp.extra, ${fields.map((field) => quoted(field.name)).join(', ')}))) == 0`);
  const validity = checks.join(' && ') || 'true';
  const steps = [staticStep({ input: values }, selected), ...checks.map((check) => preflight(check, invalidParameters, selected))];
  const serialized = Object.fromEntries(fields.map((field) => [field.name, wireValue(field, `get(temp.input, ${quoted(field.name)})`, schema.validation_rules)]));
  if (extra && fields.some((field) => field.name === 'location') && fields.some((field) => field.name === 'uule')) {
    const needs = `${present('temp.input.location')} && !${present('temp.input.uule')}`;
    steps.push(preflight(`!(${needs}) || ${regex('temp.input.location', '^[\\x00-\\x7F]*$')}`, 'Encoded location must be provided for this location.', selected));
    const index = 'length(trim(temp.input.location)) % 52';
    const encoded = `'w+CAIQICI' + substring('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz', ${index}, ${index} + 1) + replace(base64(trim(temp.input.location)), '/=+$/', '')`;
    serialized.uule = expression(`if(${needs}, ${encoded}, ifempty(temp.input.uule, undefined))`);
  }
  steps.push(staticStep({ request: serialized }, selected));
  return { steps, selected, validity };
}

function validBusiness(code, allowed = ['0', '200']) {
  return `contains(${list(allowed)}, toString(${code}))`;
}

function optionalBusiness(body = 'body') {
  return `(!contains(keys(${body}), 'code') && !contains(keys(${body}), 'error_code') && !contains(keys(${body}), 'status_code') || ${validBusiness(`ifempty(${body}.code, ifempty(${body}.error_code, ${body}.status_code))`)})`;
}

function resultBusiness(body) {
  const hasCode = `(contains(keys(${body}), 'code') || contains(keys(${body}), 'error_code') || contains(keys(${body}), 'status_code'))`;
  const envelope = `(contains(keys(${body}), 'msg') || contains(keys(${body}), 'message') || contains(keys(${body}), 'data'))`;
  return `!(${hasCode} && ${envelope}) || ${optionalBusiness(body)}`;
}

function serp(profile, catalog, snapshot) {
  const output = [
    staticStep({ extra: expression(`ifempty(parameters.extra_parameters_json, ${emptyObject})`) }),
    preflight(`${object('temp.extra')} && contains(${list(catalog.engines.map((item) => item.id))}, parameters.engine)`),
  ];
  for (const schema of catalog.engines) {
    const visible = schema.fields.filter((field) => !protectedField.test(field.name));
    const fields = [...visible, ...hiddenFields(snapshot, schema.id).filter((field) => !visible.some((item) => item.name === field.name))];
    if (schema.id === 'google') {
      const index = fields.findIndex((field) => field.name === 'num');
      const reviewedNum = { name: 'num', type: 'number', required: false, integer: true, min: 1 };
      if (index < 0) fields.push(reviewedNum);
      else fields[index] = reviewedNum;
    }
    const { steps, selected } = inputSteps(schema, fields, 'engine', 'parameters.engine_parameters', true);
    output.push(...steps, request(profile.scraperOrigin + profile.serpPath, {
      condition: selected,
      body: { '{{...}}': '{{temp.request}}', engine: schema.id, isjson: 1, json: '1' },
      headers: { Authorization: 'Bearer {{connection.apiKey}}', Accept: 'application/json', platform: 'make', Origin: 'make', 'api-source': 'sdk' },
      response: { valid: expression(`${successfulHttp} && ${optionalBusiness()}`), temp: { root: '{{body}}', query: expression(`ifempty(get(temp.request, ${quoted(schema.query_field || '')}), null)`) } },
    }));
  }
  output.push(...unpack("if(contains(keys(temp.root), 'data') && (contains(keys(temp.root), 'code') || contains(keys(temp.root), 'error_code') || contains(keys(temp.root), 'status_code')), temp.root.data, temp.root)", 'payload'));
  output.push(staticStep({ taskId: '{{ifempty(temp.root.task_id, temp.payload.task_id)}}' }));
  output.push(...unpack("if(contains(keys(temp.payload), 'result'), temp.payload.result, temp.payload)", 'result'));
  output.push(preflight(`(${object('temp.result')} || substring(createJSON(temp.result), 0, 1) == '[')`, protocolError));
  output.push(...finish({ engine: '{{parameters.engine}}', query: '{{temp.query}}', task_id: expression(`if(${validTask('temp.taskId')}, temp.taskId, undefined)`), result: '{{temp.result}}' }));
  return output;
}

function statusRequest(profile) {
  const statuses = "map(body.data, 'status', 'task_id', parameters.task_id)";
  return request(profile.apiOrigin + profile.taskStatusPath, {
    headers: { sign: '{{connection.apiKey}}', Accept: 'application/json' },
    body: { tasks_ids: '{{parameters.task_id}}', api_source: 'sdk', source_platform: 'make' },
    response: { valid: expression(`${successfulHttp} && toString(body.code) == '200' && length(${statuses}) == 1 && contains(${list(['Running', 'Ready', 'Failed'])}, first(${statuses}))`), temp: { taskStatus: expression(`first(${statuses})`) } },
  });
}

function results(profile) {
  const downloadValid = `${regex('temp.download', downloadPattern(profile))} && ${queryValue('temp.download', 'task_id')} == parameters.task_id`;
  const key = `ifempty(${queryValue('temp.download', 'api_key')}, '')`;
  return [
    preflight(validTask('parameters.task_id')),
    statusRequest(profile),
    preflight("temp.taskStatus == 'Ready'", expression("if(temp.taskStatus == 'Running', 'The task is still running. Retry result retrieval later.', 'The scraping task failed. Check the task details.') + ' Task ID: ' + parameters.task_id + '.'")),
    request(profile.apiOrigin + profile.taskDownloadPath, {
      condition: "temp.taskStatus == 'Ready'", headers: { sign: '{{connection.apiKey}}', Accept: 'application/json' },
      body: { tasks_id: '{{parameters.task_id}}', type: 'json', api_source: 'sdk', source_platform: 'make' },
      response: { valid: expression(`${successfulHttp} && toString(body.code) == '200' && body.data.tasks_ids == parameters.task_id`), temp: { download: '{{body.data.download}}' } },
    }),
    preflight(downloadValid, 'The service returned an invalid download address.'),
    staticStep({ downloadKey: '' }),
    staticStep({ downloadKey: expression(`decodeURL(${key})`) }, "contains(temp.download, '?api_key=') || contains(temp.download, '&api_key=')"),
    request('{{temp.download}}', {
      condition: downloadValid, method: 'GET', headers: { Accept: 'application/json' },
      // `length` is defined for text here; a character count is a conservative
      // bound for the byte budget because UTF-8 never uses fewer bytes than
      // characters. `length(toBinary(...))` was never executed on Make and is
      // not a documented combination.
      response: { type: 'text', valid: { condition: expression(`${successfulHttp} && length(body) <= common.maxResultBytes`), message: 'The result exceeds the supported response size or the download failed.', type: 'DataError' }, temp: { rawResult: '{{body}}' } },
    }),
    preflight("substring(trim(temp.rawResult), 0, 1) == '[' || substring(trim(temp.rawResult), 0, 1) == '{'", protocolError),
    staticStep({ parsed: '{{parseJSON(temp.rawResult)}}' }),
    preflight(resultBusiness('temp.parsed'), protocolError),
    staticStep({ records: "{{if(substring(trim(temp.rawResult), 0, 1) == '[', temp.parsed, add(emptyarray, temp.parsed))}}" }),
    ...finish({ task_id: '{{parameters.task_id}}', task_status: 'Ready', record_count: '{{length(temp.records)}}', records: '{{temp.records}}' }, [escapedSecret('temp.downloadKey'), 'encodeURL(temp.downloadKey)']),
  ];
}

function safeKeys(value, allowPlatform = false) {
  const joined = `join(keys(${value}), '|')`;
  const blocked = 'authorization|sign|token|api[_-]?key|key|access_token|host|cookie|' + (allowPlatform ? '' : 'platform|') + 'origin|api[_-]source|source_platform|engine_host|endpoint|baseurl|content-length|content-type|transfer-encoding|proxy-authorization|__proto__|constructor|prototype|json|isjson';
  return `(${regex(joined, '^(?:[A-Za-z][A-Za-z0-9_-]*(?:\\|[A-Za-z][A-Za-z0-9_-]*)*)?$')} && replace(${joined}, ${quoted('/(^|\\|)(' + blocked + ')(?=\\||$)/gi')}, '') == ${joined})`;
}

function universal(profile) {
  const steps = [
    staticStep({ userHeaders: "{{toCollection(ifempty(parameters.headers, emptyarray), 'key', 'value')}}", userQuery: "{{toCollection(ifempty(parameters.query, emptyarray), 'key', 'value')}}", userBody: expression(`ifempty(parameters.body, ${emptyObject})`) }),
    preflight(`contains(${list(['SERP', 'Web Scraper Submission', 'Web Scraper Tasks'])}, parameters.service) && contains(${list(['GET', 'POST'])}, parameters.method) && contains(${list(['json', 'urlencoded'])}, parameters.encoding) && ${object('temp.userBody')}`),
    preflight(`${safeKeys('temp.userHeaders')} && length(keys(temp.userHeaders)) == length(ifempty(parameters.headers, emptyarray)) && length(keys(temp.userQuery)) == length(ifempty(parameters.query, emptyarray)) && !contains(join(map(parameters.headers, 'value'), ''), '\r') && !contains(join(map(parameters.headers, 'value'), ''), '\n')`),
  ];
  for (const service of ['SERP', 'Web Scraper Submission', 'Web Scraper Tasks']) {
    const selected = `parameters.service == ${quoted(service)}`;
    const isSerp = service === 'SERP';
    const task = service === 'Web Scraper Tasks';
    const pathValid = task ? regex('parameters.path', '^/api/web-scraper-api/[A-Za-z0-9_-]+$') : `parameters.path == ${quoted(isSerp ? profile.serpPath : profile.builderPath)}`;
    const allowed = `${pathValid} && ${safeKeys('temp.userQuery', isSerp)} && ${safeKeys('temp.userBody', isSerp)} && (parameters.method != 'GET' || length(keys(temp.userBody)) == 0)`;
    steps.push(preflight(allowed, 'Invalid parameters. Use an allowed relative API path and fields.', selected));
    const controls = isSerp ? { isjson: 1, json: '1' } : { api_source: 'sdk', source_platform: 'make' };
    steps.push(request((task ? profile.apiOrigin : profile.scraperOrigin) + '{{parameters.path}}', {
      condition: `${selected} && ${allowed}`, method: '{{parameters.method}}', type: '{{parameters.encoding}}', submit: true,
      headers: { '{{...}}': '{{temp.userHeaders}}', ...(task ? { sign: '{{connection.apiKey}}' } : { Authorization: 'Bearer {{connection.apiKey}}' }), Accept: 'application/json', ...(isSerp ? { platform: 'make', Origin: 'make', 'api-source': 'sdk' } : {}) },
      qs: { '{{...}}': '{{temp.userQuery}}', ...Object.fromEntries(Object.entries(controls).map(([key, value]) => [key, expression(`if(parameters.method == 'GET', ${quoted(value)}, undefined)`)])) },
      body: { '{{...}}': '{{temp.userBody}}', ...controls },
      response: { valid: expression(`${successfulHttp} && ${optionalBusiness()}`), temp: { universalBody: '{{body}}', statusCode: '{{statusCode}}', safeHeaders: "{{pick(headers, 'content-type', 'content-length', 'retry-after', 'x-request-id')}}" } },
    }));
  }
  steps.push(staticStep({ universalBody: { '{{...}}': "{{omit(temp.universalBody, 'data')}}", data: "{{omit(temp.universalBody.data, 'download')}}" } }, `parameters.service == 'Web Scraper Tasks' && parameters.path == ${quoted(profile.taskDownloadPath)}`));
  return [...steps, ...finish({ body: '{{temp.universalBody}}', headers: '{{temp.safeHeaders}}', statusCode: '{{temp.statusCode}}' })];
}

export function nativeConnection(profile) {
  const value = request(profile.apiOrigin + profile.connectionCheckPath, {
    method: 'GET', headers: { Authorization: 'Bearer {{parameters.apiKey}}', Accept: 'application/json' },
    qs: { start_date: '{{temp.today}}', end_date: '{{temp.today}}', timezone: '+00:00' },
    response: { valid: expression(`${successfulHttp} && toString(body.code) == '0'`), data: { apiKey: '{{parameters.apiKey}}' } },
  });
  value.temp = { today: "{{formatDate(now, 'YYYY-MM-DD', 'UTC')}}" };
  delete value.response.output;
  return value;
}

export function nativeCommunications(profile, catalog, snapshot) {
  return {
    runSerpQuery: serp(profile, catalog, snapshot),
    createScrapingTask: dynamicScraperSubmission(profile, { request, finish, message, validTask }),
    getScrapingTask: [preflight(validTask('parameters.task_id')), statusRequest(profile), ...finish({ task_id: '{{parameters.task_id}}', status: '{{temp.taskStatus}}' })],
    getScrapingResults: results(profile),
    makeApiCall: universal(profile),
  };
}
