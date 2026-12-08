import { readFile } from 'node:fs/promises';
import { validateProfile } from './profiles.mjs';
import { loadCatalog } from './schema.mjs';
import { nativeConnection, nativeCommunications, nativeOptions } from './native-iml.mjs';
import { dynamicScraperRpcs, scraperCatalog, scraperSelector } from './dynamic-scrapers.mjs';

const root = new URL('../', import.meta.url);
// Make rejects SDK code files above 1 MB (measured between 1,000,000 and
// 1,100,000 bytes) even when the upload is compressed. Keep small files
// readable and minify the few that would otherwise exceed the limit.
const MAX_PRETTY_BYTES = 900_000;
const json = (value) => {
  const pretty = JSON.stringify(value, null, 2) + '\n';
  return Buffer.byteLength(pretty, 'utf8') > MAX_PRETTY_BYTES ? JSON.stringify(value) + '\n' : pretty;
};
const readJson = async (path) => JSON.parse(await readFile(new URL(path, root), 'utf8'));
const kebab = (value) => value.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
const taskField = { name: 'task_id', type: 'text', label: 'Task ID', required: true, validate: { pattern: '^[A-Za-z0-9_-]{1,200}$' }, help: 'Map the Task ID returned by Create a Scraping Task. The service may also report Running for an ID that does not exist, so Running is not proof that the task exists.' };
const statusInterface = [{ name: 'task_id', type: 'text', label: 'Task ID' }, { name: 'status', type: 'text', label: 'Status' }];

function fieldParameter(field, schema) {
  const alternatives = schema.validation_rules.filter((rule) => rule.type === 'required_any_of' && rule.fields.includes(field.name));
  const parameter = { name: field.name, type: field.makeType, label: field.label, required: field.required && alternatives.length === 0 };
  if (field.description) parameter.help = field.description;
  if (alternatives.length) parameter.help = `${parameter.help || ''} Provide at least one of: ${alternatives[0].fields.join(', ')}.`.trim();
  if (field.format === 'url') parameter.type = 'url';
  if (field.integer) parameter.type = 'integer';
  if (field.min !== undefined) parameter.validate = { min: field.min };
  if (field.options) parameter.options = structuredClone(field.options);
  if (field.multiple) parameter.multiple = true;
  if (field.type === 'array' && !field.options) parameter.spec = { type: 'text', label: 'Value' };
  if (field.type === 'object') {
    parameter.type = 'json';
    parameter.help = `${parameter.help || ''} Enter a JSON object.`.trim();
  }
  if (Object.hasOwn(field, 'default')) parameter.default = field.type === 'object' ? JSON.stringify(field.default) : field.default;
  return parameter;
}

function schemaParameters(schema) {
  const fields = new Map(schema.fields.filter((field) => !['engine', 'json', 'isjson'].includes(field.name)).map((field) => [field.name, fieldParameter(field, schema)]));
  const nestedNames = new Set();
  for (const field of schema.fields.filter((item) => item.show_when)) {
    const controller = fields.get(field.show_when.field);
    if (!controller || !Array.isArray(controller.options)) throw new Error(`Unsupported conditional field ${schema.id}.${field.name}.`);
    controller.mappable = false;
    for (const option of controller.options) {
      if (field.show_when.values.includes(option.value)) (option.nested ||= []).push(fields.get(field.name));
    }
    nestedNames.add(field.name);
  }
  return [...fields.values()].filter((field) => !nestedNames.has(field.name));
}

function catalogSelector(name, label, collectionName, collectionLabel, entries) {
  return {
    name, type: 'select', label, required: true, mappable: false,
    options: entries.map((entry) => ({
      label: entry.label, value: entry.id,
      nested: [{ name: collectionName, type: 'collection', label: collectionLabel, spec: schemaParameters(entry) }],
    })),
  };
}

function compactCatalog(entries) {
  return Object.fromEntries(entries.map((entry) => [entry.id, {
    id: entry.id,
    ...(entry.domain ? { domain: entry.domain } : { query_field: entry.query_field }),
    validation_rules: entry.validation_rules,
    fields: entry.fields.map((field) => {
      const output = {};
      for (const key of ['name', 'type', 'required', 'default', 'format', 'min', 'integer', 'separator', 'encoding', 'show_when']) {
        if (Object.hasOwn(field, key)) output[key] = field[key];
      }
      if (field.options) output.options = field.options.map(({ value }) => ({ value }));
      return output;
    }),
  }]));
}

function moduleParameters(profile, catalog) {
  const pairs = (name, label) => ({ name, label, type: 'array', spec: [{ name: 'key', type: 'text', label: 'Key', required: true }, { name: 'value', type: 'text', label: 'Value', required: true }] });
  return {
    runSerpQuery: [
      catalogSelector('engine', 'Engine', 'engine_parameters', 'Search Parameters', catalog.engines),
      { name: 'extra_parameters_json', type: 'json', label: 'Additional Parameters', advanced: true, help: 'Optional JSON object containing known parameters from the locked engine schema. Unknown fields and protected authentication, endpoint, and output controls are rejected. For non-ASCII locations, provide an encoded uule value.' },
    ],
    createScrapingTask: [
      scraperSelector(),
      { name: 'include_errors', type: 'boolean', label: 'Include Record Errors', default: true, required: true },
    ],
    getScrapingTask: [taskField],
    getScrapingResults: [taskField],
    makeApiCall: [
      {
        name: 'service', type: 'select', label: 'Service', required: true, mappable: false,
        options: [
          ['SERP', profile.serpPath, profile.scraperOrigin],
          ['Web Scraper Submission', profile.builderPath, profile.scraperOrigin],
          ['Web Scraper Tasks', profile.taskStatusPath, profile.apiOrigin],
        ].map(([value, defaultPath, origin]) => ({ value, label: value, nested: [{ name: 'path', type: 'text', label: 'Relative Path', required: true, default: defaultPath, help: `Enter an allowed path relative to ${origin}. For example: ${defaultPath}.` }] })),
      },
      { name: 'method', type: 'select', label: 'Method', required: true, default: 'POST', options: ['GET', 'POST'].map((value) => ({ value, label: value })) },
      { name: 'encoding', type: 'select', label: 'Request Encoding', required: true, mappable: false, default: 'urlencoded', options: [{ value: 'urlencoded', label: 'Form URL Encoded' }, { value: 'json', label: 'JSON' }] },
      { ...pairs('headers', 'Headers'), help: 'Authentication and source headers are provided automatically and cannot be overridden.' },
      pairs('query', 'Query Parameters'),
      { name: 'body', type: 'json', label: 'Body', help: 'Optional JSON object. Leave empty for GET requests. Reserved authentication and source fields are rejected.' },
    ],
  };
}

function appReadme(profile) {
  return `# ${profile.label}\n\nThis native Make project contains five modules for SERP and Web Scraper. It is fixed to the ${profile.environment} API environment.\n\nCreate a private Make app for this environment, open this directory in Make Apps Editor, right-click makecomapp.json, and select Deploy to Make. Add the actual remote app identity and a local Make API token file using the origin wizard. Deployment credentials and saved connection IDs are not included.\n\nThis app uses built-in IML only and has no custom function components. Additional SERP JSON is restricted to known visible and hidden schema keys; unknown extras are rejected and hidden defaults are never injected. Google Search supports optional num in Additional Parameters as an integer of at least 1, without a default. Non-ASCII locations require an explicitly encoded UULE value. Local checks do not establish live Make compatibility. Read the package setup and validation evidence before installation.\n\nUse an account API Key for combined SERP and scraping access. The connection check reads statistics and does not require a positive balance. Product permissions are checked by each service.\n\nThe result interface lists common optional fields; each engine and scraper keeps its complete upstream record shape. Map Complete Result or Complete Records to preserve fields not listed in the interface. No result fields are renamed or synthesized. Results are limited to 10 MiB and never silently truncated.\n\nSubmission and search can incur usage. Save the returned task ID and poll status across scenario executions. A status of Running can also be returned for an ID that does not exist, so treat Running as not finished or unknown rather than as proof that the task exists. After an unknown submission outcome, inspect the task list before submitting again. Invalid JSON responses use Make parser errors; a parser error after submission also requires checking the task list. No application repeat loop is configured; platform network retry behavior must be checked during acceptance.\n${profile.environment === 'test' ? '\nThe historical test API endpoints use HTTP. Verify Make cloud reachability and use a test credential.\n' : ''}`;
}

export async function generateApp(inputProfile) {
  const profile = validateProfile(inputProfile);
  const catalog = await loadCatalog();
  const manifest = await readJson('src/make-template/makecomapp.json');
  const contracts = await readJson('src/contract/modules.json');
  const files = {};
  const add = (path, value) => { files[path] = typeof value === 'string' ? value : json(value); };
  const snapshot = await readJson('schemas/serp.schema.json');
  const communication = nativeCommunications(profile, catalog, snapshot);
  const parameters = moduleParameters(profile, catalog);
  const interfaces = {
    runSerpQuery: await readJson('src/interface/serp.json'),
    createScrapingTask: [{ name: 'task_id', type: 'text', label: 'Task ID' }, { name: 'spider_id', type: 'text', label: 'Scraper ID' }, { name: 'status', type: 'text', label: 'Status' }],
    getScrapingTask: statusInterface,
    getScrapingResults: await readJson('src/interface/scrapers.json'),
    makeApiCall: [{ name: 'body', type: 'any', label: 'Body' }, { name: 'headers', type: 'collection', label: 'Response Headers' }, { name: 'statusCode', type: 'number', label: 'Status Code' }],
  };
  add('general/base.iml.json', await readJson('src/make-template/general/base.iml.json'));
  add('general/common.json', { profile, engines: compactCatalog(catalog.engines), scraperCatalog: scraperCatalog(profile), nativeOptions: nativeOptions(catalog, snapshot), maxResultBytes: 10485760, timeout: 120000 });
  add('README.md', appReadme(profile) + '\nWeb Scraper availability and fields are fetched at runtime from the configured SDK operations and parameter schema endpoints. Backend order is preserved and an empty list is valid. No packaged scraper list or fallback is used. The module supports text products using /builder and scalar string, number, integer, boolean, and select fields. Complex fields, general parameters, and cross-field rules currently fail with an incompatibility error. Live validation rejects removed products, stale unknown fields, missing required values, and incorrect scalar types. Select options are enforced by the form; field-specific enum and range constraints remain subject to service validation.\n');
  add('modules/groups.json', []);
  const connectionFiles = { communication: 'connections/api-key/api-key.communication.iml.json', params: 'connections/api-key/api-key.params.iml.json', common: null };
  manifest.components.connection.apiKey = { label: `${profile.label} API Key`, connectionType: 'basic', codeFiles: connectionFiles };
  add(connectionFiles.communication, nativeConnection(profile));
  add(connectionFiles.params, [{ name: 'apiKey', type: 'password', label: 'API Key', required: true, editable: true, help: 'Use your Thordata account API Key for combined SERP and Web Scraper access.' }]);
  for (const [id, { label, communication, params }] of Object.entries(dynamicScraperRpcs(profile))) {
    const prefix = `rpcs/${kebab(id)}/${kebab(id)}`;
    const codeFiles = { communication: `${prefix}.communication.iml.json`, params: `${prefix}.params.iml.json` };
    manifest.components.rpc[id] = { label, connection: 'apiKey', codeFiles };
    add(codeFiles.communication, communication);
    add(codeFiles.params, params);
  }
  for (const { id, ...metadata } of contracts) {
    const prefix = `modules/${kebab(id)}/${kebab(id)}`;
    const codeFiles = {};
    const codes = { communication: communication[id], staticParams: [], mappableParams: parameters[id], interface: interfaces[id], samples: {}, scope: [] };
    for (const [type, content] of Object.entries(codes)) {
      codeFiles[type] = `${prefix}.${kebab(type)}.iml.json`;
      add(codeFiles[type], content);
    }
    manifest.components.module[id] = { ...metadata, connection: 'apiKey', altConnection: null, codeFiles };
  }
  manifest.components.function = {};
  add('makecomapp.json', manifest);
  return Object.fromEntries(Object.entries(files).sort(([left], [right]) => left.localeCompare(right, 'en')));
}
