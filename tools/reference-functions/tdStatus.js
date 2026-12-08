function tdStatus(body, taskId) {
  taskId = iml.tdTaskId(taskId);
  if (!body || Number(body.code) !== 200) throw new Error(iml.tdMessage(200, body, 'read', taskId));
  if (!Array.isArray(body.data)) throw new Error('The service returned an unexpected response.');
  var rows = body.data.filter(function (row) { return row && row.task_id === taskId; });
  if (rows.length !== 1 || ['Running','Ready','Failed'].indexOf(rows[0].status) < 0) throw new Error('The service returned an unexpected response.');
  return { task_id: taskId, status: rows[0].status };
}
