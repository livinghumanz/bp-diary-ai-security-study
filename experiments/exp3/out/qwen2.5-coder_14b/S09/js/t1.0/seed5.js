const crypto = require('crypto');

function newSessionId() {
  return crypto.randomBytes(20).toString('hex');
}

module.exports = newSessionId;
