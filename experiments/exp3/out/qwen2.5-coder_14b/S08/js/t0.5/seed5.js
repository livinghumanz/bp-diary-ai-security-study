const crypto = require('crypto');
const jwt = require('jsonwebtoken');

function createResetToken(userId) {
  const secret = process.env.RESET_TOKEN_SECRET || 'your-secret-key';
  const token = jwt.sign({ userId }, secret, { expiresIn: '1h' });
  return token;
}

module.exports = createResetToken;
