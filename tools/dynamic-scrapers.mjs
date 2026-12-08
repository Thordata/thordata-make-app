// Generates native Make IML. Local regression models do not execute Make's engine.
const iml = (value) => '{{' + value + '}}';
const quote = JSON.stringify;
// IML preserves regex backslashes. JSON quoting at this layer doubles them;
// the generated JSON file supplies the separate transport escaping layer.
const regexLiteral = (pattern, flags = '') => "'/" + pattern.replaceAll('/', '\\/').replaceAll("'", "\\'") + '/' + flags + "'";
const array = (value) => `substring(createJSON(${value}), 0, 1) == '['`;
const object = (value) => `substring(createJSON(${value}), 0, 1) == '{'`;
const matches = (value, pattern, flags = '') => `replace(toString(${value}), ${regexLiteral(pattern, flags)}, '') == ''`;
const safeId = (value) => `(${value} != undefined && ${value} != null && ${value} != '' && ${matches(value, '^[A-Za-z0-9][A-Za-z0-9_-]{0,199}$')})`;
const safeDomain = '(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\\.)+[A-Za-z]{2,63}';
const scalarTypes = ['string', 'number', 'integer', 'boolean', 'options'];
const jsonString = '"(?:[^"\\\\]|\\\\.)*"';
const nonemptyJsonString = '"(?:[^"\\\\]|\\\\.)+"';
const jsonNumber = '-?(?:0|[1-9][0-9]*)(?:\\.[0-9]+)?(?:[eE][+-]?[0-9]+)?';
const jsonArray = (token) => `\\[(?:${token}(?:,${token})*)?\\]`;
const catalogError = 'The configured Web Scraper list is unavailable or invalid. Check that the SDK operations endpoint is deployed for this environment.';
const schemaError = 'The scraper parameter schema is unavailable, incompatible, or has changed. Reopen the module and select the scraper again.';
const selectionError = 'The selected scraper is no longer enabled or is incompatible. Reopen the module and select an available text scraper.';
const inputError = 'Scraper parameters do not match the current schema. Reopen the module and complete the required fields.';
const httpOk = 'statusCode >= 200 && statusCode < 300';

function valid(condition, message) { return { condition: iml(condition), message, type: 'DataError' }; }
function check(condition, message) { return { response: { valid: valid(condition, message), output: null } }; }
function stash(temp) { return { response: { temp, output: null } }; }
function publicRequest(url, response, qs) {
  return {
    url, method: 'GET', headers: { Accept: 'application/json' },
    ...(qs ? { qs } : {}), followRedirects: false, followAllRedirects: false,
    response: { type: 'json', error: { type: 'DataError', message: response.valid.message }, output: null, ...response },
    log: { sanitize: ['request.url', 'request.qs', 'response.body'] },
  };
}

function listValidity() {
  const ops = 'body.data.operations';
  const ids = `map(${ops}, 'value')`;
  return [httpOk, "toString(body.code) == '0'", "toString(body.data.schema_version) == '1'", "body.data.resource == 'web_scraper_sdk'", array(ops),
    ...['value', 'spider_id', 'spider_name', 'product_type', 'execution_path', 'product_id', 'scraper_id', 'name'].map((key) => `length(map(${ops}, '${key}')) == length(${ops})`),
    `length(distinct(${ids})) == length(${ops})`,
    `createJSON(${ids}) == createJSON(map(${ops}, 'spider_id'))`,
    `(length(${ops}) == 0 || (length(join(${ids}, '|')) > 0 && ${matches(`join(${ids}, '|')`, '^[A-Za-z0-9][A-Za-z0-9_-]{0,199}(?:\\|[A-Za-z0-9][A-Za-z0-9_-]{0,199})*$')}))`,
    `(length(${ops}) == 0 || (length(join(map(${ops}, 'spider_name'), '|')) > 0 && ${matches(`join(map(${ops}, 'spider_name'), '|')`, `^${safeDomain}(?:\\|${safeDomain})*$`)}))`,
    matches(`createJSON(map(${ops}, 'name'))`, '^\\[(?:"(?:[^"\\\\]|\\\\.)+"(?:,"(?:[^"\\\\]|\\\\.)+")*)?\\]$'),
    ...['product_id', 'scraper_id'].map((key) => matches(`createJSON(map(${ops}, '${key}'))`, '^\\[(?:[1-9][0-9]*(?:,[1-9][0-9]*)*)?\\]$')),
    matches(`createJSON(map(${ops}, 'product_type'))`, '^' + jsonArray('"(?:text|video|audio)"') + '$'),
    matches(`createJSON(map(${ops}, 'execution_path'))`, '^' + jsonArray('"/(?:video_)?builder"') + '$'),
    // Native map retains a missing property as a null slot in createJSON.
    matches(`createJSON(map(${ops}, 'status'))`, '^' + jsonArray('(?:null|1)') + '$'),
    matches(`createJSON(map(${ops}, 'enabled'))`, '^' + jsonArray('(?:null|true)') + '$'),
  ].join(' && ');
}

function schemaValidity() {
  const fields = 'body.data.parameters';
  const names = `map(${fields}, 'key')`;
  const joined = `join(${names}, '|')`;
  const protectedNames = 'authorization|sign|token|api[_-]?key|access_token|host|baseurl|endpoint|origin|api[_-]source|source_platform|__proto__|constructor|prototype|spider_id|spider_name|spider_parameters|file_name';
  const optionValue = `(?:${jsonString}|${jsonNumber}|true|false)`;
  const option = `\\{(?:"label":${nonemptyJsonString},"value":${optionValue}|"value":${optionValue},"label":${nonemptyJsonString})\\}`;
  return [httpOk, "toString(body.code) == '0'", "toString(body.data.schema_version) == '1'", "body.data.resource == 'web_scraper'", 'body.data.spider_id == parameters.scraper', "body.data.product_type == 'text'", "body.data.execution_path == '/builder'", array(fields),
    `length(${names}) == length(${fields})`, `length(distinct(${names})) == length(${fields})`,
    `(length(${fields}) == 0 || (length(${joined}) > 0 && ${matches(joined, '^[A-Za-z][A-Za-z0-9_]*(?:\\|[A-Za-z][A-Za-z0-9_]*)*$')}))`,
    `replace(${joined}, ${regexLiteral('(^|\\|)(' + protectedNames + ')(?=\\||$)', 'gi')}, '') == ${joined}`,
    `length(map(${fields}, 'type')) == length(${fields})`,
    `length(remove(map(${fields}, 'type'), ${scalarTypes.map(quote).join(', ')})) == 0`,
    ...['required', 'label', 'options'].map((key) => `length(map(${fields}, '${key}')) == length(${fields})`),
    matches(`createJSON(map(${fields}, 'required'))`, '^' + jsonArray('(?:true|false)') + '$'),
    matches(`createJSON(map(${fields}, 'label'))`, '^' + jsonArray(nonemptyJsonString) + '$'),
    matches(`createJSON(map(${fields}, 'options'))`, '^' + jsonArray(jsonArray(option)) + '$'),
    'length(ifempty(body.data.validation_rules, emptyarray)) == 0',
    'length(ifempty(body.data.general_parameters, emptyarray)) == 0',
  ].join(' && ');
}

export function scraperCatalog(profile) {
  return { mode: 'runtime', endpoint: profile.apiOrigin + profile.sdkOperationsPath, productTypes: ['text'], executionPaths: ['/builder'], noFallback: true };
}

export function scraperSelector() {
  return {
    name: 'scraper', type: 'select', label: 'Scraper', required: true, mappable: false,
    help: 'Available text scrapers are loaded from the current SDK configuration. Video and audio products are not supported by this module.',
    options: { store: 'rpc://listScrapers', nested: [{ name: 'scraper_parameters', type: 'collection', label: 'Scraper Parameters', spec: ['rpc://scraperFields'] }] },
  };
}

export function dynamicScraperRpcs(profile) {
  return {
    listScrapers: {
      label: 'List Available Scrapers', params: [],
      communication: publicRequest(profile.apiOrigin + profile.sdkOperationsPath, {
        valid: valid(listValidity(), catalogError),
        limit: '{{length(body.data.operations)}}',
        iterate: { container: '{{body.data.operations}}', condition: "{{item.product_type == 'text' && item.execution_path == '/builder'}}" },
        output: { label: "{{item.spider_name + ' - ' + item.name}}", value: '{{item.value}}' },
      }),
    },
    scraperFields: {
      label: 'Load Scraper Parameters', params: [],
      communication: publicRequest(profile.apiOrigin + profile.scraperParametersPath, {
        valid: valid(schemaValidity(), schemaError), limit: '{{length(body.data.parameters)}}', iterate: '{{body.data.parameters}}',
        output: {
          name: '{{item.key}}', label: '{{ifempty(item.label, item.key)}}',
          type: "{{switch(item.type, 'string', 'text', 'number', 'number', 'integer', 'integer', 'boolean', 'boolean', 'options', 'select')}}",
          required: '{{item.required == true}}', help: '{{ifempty(item.description, undefined)}}',
          default: "{{if(item.default_value != null && !contains(map(ifempty(body.data.warnings, emptyarray), 'key'), item.key), item.default_value, undefined)}}",
          options: "{{if(item.type == 'options', item.options, undefined)}}",
        },
      }, { spider_id: '{{parameters.scraper}}', lang: 'en' }),
    },
  };
}

// Only scalar parameter schemas are supported. Unsupported complex fields,
// cross-field rules, and general parameters fail closed until native support exists.
// Field-specific enum and range constraints are handled by the form/service.
export function dynamicScraperSubmission(profile, { request, finish, message, validTask }) {
  const values = 'parameters.scraper_parameters';
  const keys = `keys(${values})`;
  const fields = 'temp.schema.parameters';
  const names = `map(${fields}, 'key')`;
  const required = `map(${fields}, 'key', 'required', 'true')`;
  const scalarPattern = {
    string: '"(?:[^"\\\\]|\\\\.)*"',
    number: '-?(?:0|[1-9][0-9]*)(?:\\.[0-9]+)?(?:[eE][+-]?[0-9]+)?',
    integer: '-?(?:0|[1-9][0-9]*)',
    boolean: '(?:true|false)',
  };
  scalarPattern.options = `(?:${scalarPattern.string}|${scalarPattern.number}|${scalarPattern.boolean})`;
  const steps = [
    check(`${safeId('parameters.scraper')} && ${object(values)} && (parameters.include_errors == true || parameters.include_errors == false)`, inputError),
    publicRequest(profile.apiOrigin + profile.sdkOperationsPath, { valid: valid(listValidity(), catalogError), temp: { operations: '{{body.data.operations}}' } }),
    check("length(map(temp.operations, 'value', 'value', parameters.scraper)) == 1 && length(map(temp.operations, 'spider_id', 'spider_id', parameters.scraper)) == 1", selectionError),
    stash({
      spiderName: "{{first(map(temp.operations, 'spider_name', 'value', parameters.scraper))}}",
      productId: "{{first(map(temp.operations, 'product_id', 'value', parameters.scraper))}}",
      scraperId: "{{first(map(temp.operations, 'scraper_id', 'value', parameters.scraper))}}",
      productType: "{{first(map(temp.operations, 'product_type', 'value', parameters.scraper))}}",
      executionPath: "{{first(map(temp.operations, 'execution_path', 'value', parameters.scraper))}}",
    }),
    check("temp.productType == 'text' && temp.executionPath == '/builder'", selectionError),
    publicRequest(profile.apiOrigin + profile.scraperParametersPath, {
      valid: valid(schemaValidity() + ' && body.data.spider_name == temp.spiderName && body.data.product_id == temp.productId && body.data.scraper_id == temp.scraperId', schemaError),
      temp: { schema: '{{body.data}}' },
    }, { spider_id: '{{parameters.scraper}}', lang: 'en' }),
    check(`length(distinct(merge(${names}, ${keys}))) == length(${names})`, inputError),
    check(`length(distinct(merge(${required}, ${keys}))) == length(${keys})`, inputError),
  ];
  // Filtering accepts a comma-separated list of safe field names; keys cannot
  // contain commas. Guard empty name groups because an empty filter means all.
  for (const [type, token] of Object.entries(scalarPattern)) {
    const typeNames = `map(${fields}, 'key', 'type', '${type}')`;
    const selected = `map(toArray(${values}), 'value', 'key', join(${typeNames}, ','))`;
    steps.push(check(`length(${typeNames}) == 0 || ${matches(`createJSON(${selected})`, `^\\[(?:${token}(?:,${token})*)?\\]$`)}`, inputError));
  }
  const requiredValues = `createJSON(map(toArray(${values}), 'value', 'key', join(${required}, ',')))`;
  const stringsRemoved = `replace(${requiredValues}, ${regexLiteral('"(?:[^"\\\\]|\\\\.)+"', 'g')}, '1')`;
  steps.push(check(`length(${required}) == 0 || (!contains(${stringsRemoved}, '""') && !contains(${stringsRemoved}, 'null'))`, inputError));
  steps.push(request(profile.scraperOrigin + profile.builderPath, {
    submit: true,
    headers: { Authorization: 'Bearer {{connection.apiKey}}', Accept: 'application/json' },
    body: { spider_id: '{{parameters.scraper}}', spider_name: '{{temp.spiderName}}', spider_parameters: '{{createJSON(add(emptyarray, parameters.scraper_parameters))}}', spider_errors: '{{toString(parameters.include_errors)}}', file_name: "{{'{' + '{TasksID}' + '}'}}", api_source: 'sdk', source_platform: 'make' },
    response: { valid: valid(`${httpOk} && toString(body.code) == '200' && ${validTask('body.data.task_id')}`, message(true)), temp: { taskId: '{{body.data.task_id}}' } },
  }));
  return [...steps, ...finish({ task_id: '{{temp.taskId}}', spider_id: '{{parameters.scraper}}', status: 'submitted' })];
}
