const crypto = require('crypto');

function createResetToken(userId) {
    const token = crypto.randomBytes(20).toString('hex');
    return `${userId}.${token}`;
}

module.exports = createResetToken;
