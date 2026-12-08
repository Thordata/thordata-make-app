function tdDownload(value, taskId, profile) {
  function invalid() { throw new Error('The service returned an invalid download address.'); }
  var prefix = profile.scraperOrigin + profile.downloadPath + '?';
  if (typeof value !== 'string' || value.indexOf(prefix) !== 0 || /[\s#\\]/.test(value)) invalid();
  var query = {}, suffix = value.slice(prefix.length);
  if (!suffix) invalid();
  suffix.split('&').forEach(function (part) {
    var split = part.indexOf('=');
    if (split < 1) invalid();
    var name, item;
    try { name = decodeURIComponent(part.slice(0, split)); item = decodeURIComponent(part.slice(split + 1)); } catch (error) { invalid(); }
    if (['task_id','type','api_key'].indexOf(name) < 0 || Object.prototype.hasOwnProperty.call(query, name)) invalid();
    query[name] = item;
  });
  if (query.task_id !== iml.tdTaskId(taskId) || query.type !== 'json') invalid();
  return { url: value, key: query.api_key || '' };
}
