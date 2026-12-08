function tdSubmitted(body, spiderId) {
  var unknown = 'The submission outcome is unknown. Check your task list before submitting again.';
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (error) { throw new Error(unknown); } }
  if (!body || typeof body !== 'object' || body.code === undefined || body.code === null) throw new Error(unknown);
  if (!body || Number(body.code) !== 200) throw new Error(iml.tdMessage(200, body, 'submit', ''));
  if (!body.data || typeof body.data.task_id !== 'string' || !/^[A-Za-z0-9_-]{1,200}$/.test(body.data.task_id)) throw new Error('The submission outcome is unknown. Check your task list before submitting again.');
  return { task_id: body.data.task_id, spider_id: spiderId, status: 'submitted' };
}
