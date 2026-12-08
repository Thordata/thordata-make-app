function tdUniversalResult(body, statusCode, headers, service, apiKey) {
  body = iml.tdJson(body);
  var code = body && typeof body === 'object' ? body.code === undefined ? body.error_code === undefined ? body.status_code : body.error_code : body.code : undefined;
  if (Number(statusCode) < 200 || Number(statusCode) >= 300 || code !== undefined && [0,200].indexOf(Number(code)) < 0) throw new Error(iml.tdMessage(statusCode,body,service === 'Web Scraper Submission' ? 'submit' : 'read',''));
  var safeHeaders = {};
  Object.keys(headers || {}).forEach(function (key) {
    if (['content-type','content-length','retry-after','x-request-id'].indexOf(key.toLowerCase()) >= 0) safeHeaders[key.toLowerCase()] = headers[key];
  });
  var result = iml.tdRedact({body:body,headers:safeHeaders,statusCode:statusCode},[apiKey]);
  if (service === 'Web Scraper Tasks' && result.body && result.body.data && result.body.data.tasks_ids && typeof result.body.data.download === 'string') result.body.data.download = '[redacted URL]';
  return result;
}
