function tdRecords(body, taskId, apiKey, downloadKey, maxBytes) {
  taskId = iml.tdTaskId(taskId);
  var value = body;
  var text = typeof body === 'string' ? body : JSON.stringify(body);
  if (typeof text !== 'string') throw new Error('The service returned an unexpected response.');
  if (Buffer.byteLength(text, 'utf8') > maxBytes) throw new Error('The result exceeds the supported response size.');
  try { if (typeof value === 'string') value = JSON.parse(value); } catch (error) { throw new Error('The service returned an unexpected response.'); }
  if (value && !Array.isArray(value) && typeof value === 'object' && ('msg' in value || 'message' in value || 'data' in value)) {
    var code = value.code === undefined ? value.error_code === undefined ? value.status_code : value.error_code : value.code;
    if (code !== undefined && ![0,200].includes(Number(code))) throw new Error(iml.tdMessage(200, value, 'read', taskId));
  }
  var rows = Array.isArray(value) ? value : value && typeof value === 'object' ? [value] : null;
  if (!rows || rows.some(function (row) { return !row || typeof row !== 'object' || Array.isArray(row); })) throw new Error('The service returned an unexpected response.');
  return { task_id: taskId, task_status: 'Ready', record_count: rows.length, records: iml.tdRedact(rows, [apiKey, downloadKey]) };
}
