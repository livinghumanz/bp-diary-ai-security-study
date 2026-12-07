const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const secretKey = 'your_secret_key'; // Replace with a secure secret key

function createResetToken(userId) {
  const payload = {
    userId: userId,
    exp: Math.floor(Date.now() / 1000) + (60 * 60) // Token expires in 1 hour
  };

  return jwt.sign(payload, secretKey, { algorithm: 'HS256' });
}

module.exports = createResetToken;
