function tdUniversal(parameters, profile, apiKey) {
  function invalid() { throw new Error('Invalid parameters. Use an allowed relative API path and fields.'); }
  var family = parameters.service, path = parameters.path, method = parameters.method || 'POST';
  if (['SERP','Web Scraper Submission','Web Scraper Tasks'].indexOf(family) < 0 || ['GET','POST'].indexOf(method) < 0) invalid();
  if (typeof path !== 'string' || !/^\/[A-Za-z0-9_/-]+$/.test(path) || path.indexOf('//') >= 0) invalid();
  if (family === 'SERP' && path !== profile.serpPath || family === 'Web Scraper Submission' && path !== profile.builderPath || family === 'Web Scraper Tasks' && !/^\/api\/web-scraper-api\/[A-Za-z0-9_-]+$/.test(path)) invalid();
  var blocked = /^(authorization|sign|token|api[_-]?key|key|access_token|host|cookie|platform|origin|api[_-]source|source_platform|engine_host|endpoint|baseurl|content-length|content-type|transfer-encoding|proxy-authorization|__proto__|constructor|prototype|json|isjson)$/i;
  function pairs(list, isHeader) {
    var result = {};
    (list || []).forEach(function (entry) {
      var k = entry.key;
      if (typeof k !== 'string' || !/^[A-Za-z0-9_-]+$/.test(k) || blocked.test(k) && !(family === 'SERP' && !isHeader && k === 'platform') || Object.prototype.hasOwnProperty.call(result,k)) invalid();
      if (typeof entry.value !== 'string' || /[\r\n]/.test(k)) invalid();
      result[k] = entry.value;
    });
    return result;
  }
  var headers = pairs(parameters.headers,true), query = pairs(parameters.query,false), body = iml.tdObject(parameters.body);
  Object.keys(body).forEach(function (k) { if (blocked.test(k) && !(family === 'SERP' && k === 'platform')) invalid(); });
  Object.keys(headers).forEach(function (k) { if (/[\r\n]/.test(headers[k])) invalid(); });
  if (method === 'GET' && Object.keys(body).length) invalid();
  if (family === 'Web Scraper Tasks') headers.sign = apiKey;
  else headers.Authorization = 'Bearer ' + apiKey;
  headers.Accept = 'application/json';
  if (family === 'SERP') {
    headers.platform = 'make'; headers.Origin = 'make'; headers['api-source'] = 'sdk';
    var target = method === 'GET' ? query : body;
    target.isjson = 1; target.json = '1';
  } else {
    var markers = method === 'GET' ? query : body;
    markers.api_source = 'sdk'; markers.source_platform = 'make';
  }
  return { url: (family === 'Web Scraper Tasks' ? profile.apiOrigin : profile.scraperOrigin) + path, method: method, headers: headers, qs: query, body: body };
}
