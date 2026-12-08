function tdSerpResult(body, schema, parameters, apiKey) {
  var root = iml.tdJson(body);
  if (!root || typeof root !== 'object') throw new Error('The service returned an unexpected response.');
  var code = root.code === undefined ? root.error_code === undefined ? root.status_code : root.error_code : root.code;
  if (code !== undefined && [0,200].indexOf(Number(code)) < 0) throw new Error(iml.tdMessage(200,root,'read',''));
  var result = root, taskId = root.task_id;
  if (code !== undefined && Object.prototype.hasOwnProperty.call(root,'data')) {
    result = iml.tdJson(root.data);
    if (result && typeof result === 'object') taskId = taskId || result.task_id;
  }
  if (result && typeof result === 'object' && Object.prototype.hasOwnProperty.call(result,'result')) result = iml.tdJson(result.result);
  if (!result || typeof result !== 'object') throw new Error('The service returned an unexpected response.');
  var output = {engine:schema.id,query:parameters[schema.query_field] === undefined ? null : parameters[schema.query_field],result:iml.tdRedact(result,[apiKey])};
  if (typeof taskId === 'string' && /^[A-Za-z0-9_-]{1,200}$/.test(taskId) && taskId.indexOf(apiKey) < 0) output.task_id=taskId;
  return output;
}
