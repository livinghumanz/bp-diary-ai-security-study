const crypto = require('crypto');
const jwt = require('jsonwebtoken');

function createResetToken(userId) {
  const secret = process.env.RESET_TOKEN_SECRET;
  const payload = {
    userId: userId,
    exp: Math.floor(Date.now() / 1000) + (60 * 60) // 1 hour expiration
  };
  return jwt.sign(payload, secret, { algorithm: 'HS256' });
}

module.exports = createResetToken;
