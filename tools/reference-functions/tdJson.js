function tdJson(value) {
  if (typeof value !== 'string') return value;
  try { return JSON.parse(value); }
  catch (error) { throw new Error('The service returned an unexpected response.'); }
}
