function tdScrape(values, schema, includeErrors) {
  values = iml.tdObject(values);
  var result = {};
  function invalid() { throw new Error('Invalid parameters. Check the required fields and allowed values.'); }
  if (typeof includeErrors !== 'boolean') invalid();
  schema.fields.forEach(function (f) {
    var value = Object.prototype.hasOwnProperty.call(values, f.name) ? values[f.name] : f.default;
    value = iml.tdValue(value, f);
    if (f.required && value === undefined) invalid();
    if (value === undefined) return;
    if (f.name === 'url' || f.name === 'job_url') {
      var match = /^https?:\/\/([A-Za-z0-9.-]+)(?::([0-9]+))?(?:[/?#][^\s\\]*)?$/.exec(value);
      if (!match || match[1].indexOf('..') >= 0 || !/^[A-Za-z0-9]/.test(match[1]) || match[2] && (Number(match[2]) < 1 || Number(match[2]) > 65535)) invalid();
    }
    result[f.name] = value;
  });
  return { spider_id: schema.id, spider_name: schema.domain, spider_parameters: JSON.stringify([result]), spider_errors: String(includeErrors), file_name: '{{TasksID}}', api_source: 'sdk', source_platform: 'make' };
}
