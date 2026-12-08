function tdDownloadAddress(body, taskId, profile) {
  body = iml.tdJson(body);
  if (!body || Number(body.code) !== 200) throw new Error(iml.tdMessage(200,body,'read',taskId));
  if (!body.data || body.data.tasks_ids !== iml.tdTaskId(taskId)) throw new Error('The service returned an unexpected response.');
  return iml.tdDownload(body.data.download,taskId,profile);
}
