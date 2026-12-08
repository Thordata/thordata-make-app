function tdUule(location) {
  var value = String(location).trim();
  if (Array.from(value).some(function (c) { return c.charCodeAt(0) > 255; })) throw new Error('Encoded location must be provided for this location.');
  var alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  return 'w+CAIQICI' + alphabet[value.length % alphabet.length] + Buffer.from(value, 'latin1').toString('base64').replace(/=+$/, '');
}
