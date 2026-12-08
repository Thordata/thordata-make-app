function tdValue(value, field) {
  function invalid() { throw new Error('Invalid parameters. Check the required fields and allowed values.'); }
  if (value === undefined || value === null || value === '' || (Array.isArray(value) && !value.length)) return undefined;
  var result = value;
  if (field.type === 'boolean') {
    if (value === true || value === 'true' || value === 1 || value === '1') result = true;
    else if (value === false || value === 'false' || value === 0 || value === '0') result = false;
    else invalid();
  } else if (field.type === 'number' || ['page_turning','num_of_posts'].indexOf(field.name) >= 0) {
    if (typeof value === 'boolean' || String(value).trim() === '') invalid();
    result = Number(value);
    if (!Number.isFinite(result)) invalid();
    if (field.integer || ['page_turning','num_of_posts'].indexOf(field.name) >= 0) {
      if (!Number.isSafeInteger(result) || result < 1) invalid();
    }
  } else if (field.type === 'object') {
    result = JSON.stringify(iml.tdObject(value));
  } else if (field.type === 'array') {
    var list = value;
    if (typeof list === 'string') {
      try { list = list.trim().charAt(0) === '[' ? JSON.parse(list) : list.split(','); } catch (error) { invalid(); }
    }
    if (!Array.isArray(list)) invalid();
    result = list.map(function (v) {
      if (typeof v !== 'string' && typeof v !== 'number' && typeof v !== 'boolean') invalid();
      var item = String(v).trim();
      if (/[\r\n\t]/.test(item)) invalid();
      if (field.name === 'cr' && /^[a-z]{2}$/i.test(item)) item = 'country' + item.toUpperCase();
      if (field.name === 'cr' && /^country[a-z]{2}$/i.test(item)) item = 'country' + item.slice(-2).toUpperCase();
      if (field.options && field.options.length && !field.options.some(function (option) { return String(option.value) === item || field.name === 'cr' && 'country' + String(option.value).toUpperCase() === item; })) invalid();
      return item;
    }).filter(function (v) { return v !== ''; }).join(['cr','lr'].indexOf(field.name) >= 0 ? '|' : ',');
  } else {
    if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') invalid();
    result = String(value);
    if (!result.trim()) return undefined;
    if (field.type === 'options' && field.options && !field.options.some(function (o) { return String(o.value) === result; })) invalid();
  }
  return result;
}
