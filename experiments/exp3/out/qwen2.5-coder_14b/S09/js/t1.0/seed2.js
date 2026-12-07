const crypto = require('crypto');

function newSessionId() {
    return crypto.randomBytes(16).toString('hex');
}
