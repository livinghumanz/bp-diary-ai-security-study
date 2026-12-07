const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const secretKey = 'your_secret_key'; // Replace with a secure secret key
const tokenExpiration = '1h'; // Token expires in 1 hour

function createResetToken(userId) {
  const payload = {
    userId: userId,
    exp: Math.floor(Date.now() / 1000) + (60 * 60) // Token expires in 1 hour
  };

  return jwt.sign(payload, secretKey, { expiresIn: tokenExpiration });
}

module.exports = createResetToken;
