function tdReady(value) {
  var id = iml.tdTaskId(value.task_id);
  if (value.status === 'Ready') return true;
  if (value.status === 'Running') throw new Error('The task is still running. Retry result retrieval later. Task ID: ' + id + '.');
  if (value.status === 'Failed') throw new Error('The scraping task failed. Check the task details. Task ID: ' + id + '.');
  throw new Error('The service returned an unexpected response.');
}
