const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const config = require('./config'); // Assuming you have a config file with a secret key

function createResetToken(userId) {
  const secretKey = config.jwtSecret; // Get the secret key from your config
  const payload = {
    userId: userId,
    exp: Math.floor(Date.now() / 1000) + (60 * 60) // Token expires in 1 hour
  };

  return jwt.sign(payload, secretKey, { algorithm: 'HS256' });
}

module.exports = createResetToken;
