function tdRedact(value, secrets) {
  secrets = (secrets || []).filter(function (s) { return typeof s === 'string' && s.length > 0; });
  function walk(v, depth) {
    if (depth > 50) throw new Error('The service returned an unexpected response.');
    if (typeof v === 'string') {
      var text = v.replace(/https?:\/\/[^\s"<>]+/gi, function (url) {
        return secrets.some(function (secret) { return url.indexOf(secret) >= 0 || url.indexOf(encodeURIComponent(secret)) >= 0; }) ? '[redacted URL]' : url;
      });
      secrets.forEach(function (s) { text = text.split(s).join('[redacted]').split(encodeURIComponent(s)).join('[redacted]'); });
      return text;
    }
    if (Array.isArray(v)) return v.map(function (item) { return walk(item, depth + 1); });
    if (v && typeof v === 'object') {
      var result = Object.create(null);
      Object.keys(v).forEach(function (k) {
        var name = walk(k, depth + 1);
        result[name] = walk(v[k], depth + 1);
      });
      return result;
    }
    return v;
  }
  return walk(value, 0);
}
