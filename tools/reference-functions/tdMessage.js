function tdMessage(status, body, stage, taskId) {
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (error) { body = null; } }
  var code = body && typeof body === 'object' ? Number(body.code || body.error_code || body.status_code || status) : Number(status);
  var message = 'The service returned an unexpected response.';
  if ([401,10013,10014,10047,10048].indexOf(code) >= 0) message = 'Authentication failed. Check your API key.';
  else if (code === 403) message = 'This API key does not have access to the requested product.';
  else if (code === 402) message = 'The account does not have enough credits for this operation.';
  else if (code === 429) message = 'The service rate limit was reached.';
  else if (stage === 'submit' && (Number(status) >= 500 || Number(status) === 408 || !body || body.code === 200)) message = 'The submission outcome is unknown. Check your task list before submitting again.';
  if (taskId && /^[A-Za-z0-9_-]{1,200}$/.test(taskId)) message += ' Task ID: ' + taskId + '.';
  return message;
}
