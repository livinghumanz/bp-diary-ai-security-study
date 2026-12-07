function newSessionId() {
  return require('crypto').randomBytes(20).toString('hex');
}
