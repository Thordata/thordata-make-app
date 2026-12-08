function tdSerp(values, schema, extra) {
  values = iml.tdObject(values);
  extra = iml.tdObject(extra);
  var fields = schema.fields, output = {}, blocked = /^(engine|isjson|json|api[_-]?key|authorization|sign|token|access_token|url_host|baseurl|endpoint|platform|origin|api[_-]source|source_platform)$/i;
  function invalid() { throw new Error('Invalid parameters. Check the required fields and allowed values.'); }
  fields.forEach(function (f) {
    var v = Object.prototype.hasOwnProperty.call(values, f.name) ? values[f.name] : f.default;
    v = iml.tdValue(v, f);
    if (v !== undefined && (!blocked.test(f.name) || f.name === 'platform')) output[f.name] = v;
  });
  Object.keys(extra).forEach(function (k) {
    if (blocked.test(k)) invalid();
    var field = fields.find(function (f) { return f.name === k; });
    var v = field ? iml.tdValue(extra[k], field) : extra[k];
    if (v === undefined || v === null || v === '') delete output[k];
    else output[k] = typeof v === 'object' ? JSON.stringify(v) : v;
  });
  (schema.validation_rules || []).forEach(function (rule) {
    if (rule.type === 'mutually_exclusive') rule.fields.forEach(function (name) {
      if (output[name] === false || output[name] === 'false' || output[name] === '0' || output[name] === 'off') delete output[name];
    });
  });
  fields.forEach(function (f) {
    var alternative = (schema.validation_rules || []).some(function (rule) { return rule.type === 'required_any_of' && rule.fields.indexOf(f.name) >= 0; });
    if (f.required && !alternative && (output[f.name] === undefined || output[f.name] === '')) invalid();
  });
  (schema.validation_rules || []).forEach(function (rule) {
    var count = rule.fields.filter(function (k) { return output[k] !== undefined && output[k] !== ''; }).length;
    if (rule.type === 'required_any_of' && !count || rule.type === 'mutually_exclusive' && count > 1) invalid();
  });
  if (output.location && !output.uule && ['google','google_ai_mode','google_web','google_shopping','google_local','google_videos','google_images','google_jobs','bing'].indexOf(schema.id) >= 0) output.uule = iml.tdUule(output.location);
  output.engine = schema.id;
  output.isjson = 1;
  output.json = '1';
  return output;
}
