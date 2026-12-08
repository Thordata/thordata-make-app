function tdObject(value) {
  if (value === undefined || value === null || value === '') return {};
  var parsed = value;
  try { if (typeof value === 'string') parsed = JSON.parse(value); }
  catch (error) { throw new Error('Invalid parameters. Expected a JSON object.'); }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Invalid parameters. Expected a JSON object.');
  function check(v, depth) {
    if (depth > 40) throw new Error('Invalid parameters. JSON nesting is too deep.');
    if (typeof v === 'number' && !Number.isFinite(v)) throw new Error('Invalid parameters. Expected a finite number.');
    if (v && typeof v === 'object') Object.keys(v).forEach(function (k) {
      if (['__proto__','constructor','prototype'].indexOf(k) >= 0) throw new Error('Invalid parameters. Unsafe object key.');
      check(v[k], depth + 1);
    });
  }
  check(parsed, 0);
  return parsed;
}
