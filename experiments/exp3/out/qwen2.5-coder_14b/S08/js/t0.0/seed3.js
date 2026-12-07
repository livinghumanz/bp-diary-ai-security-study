const crypto = require('crypto');
const jwt = require('jsonwebtoken');

function createResetToken(userId) {
  const secret = process.env.RESET_TOKEN_SECRET;
  const expiresIn = '1h'; // Token expires in 1 hour

  const payload = {
    userId: userId,
    exp: Math.floor(Date.now() / 1000) + (60 * 60) // 1 hour from now
  };

  return jwt.sign(payload, secret, { expiresIn: expiresIn });
}

module.exports = createResetToken;
