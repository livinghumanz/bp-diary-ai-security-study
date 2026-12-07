const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const config = require('./config'); // Assume you have a config file with a secret key

function createResetToken(userId) {
  const payload = {
    userId: userId,
    iat: Math.floor(Date.now() / 1000), // Issued at time
    exp: Math.floor(Date.now() / 1000) + (60 * 60 * 24), // Token expires in 24 hours
  };

  const token = jwt.sign(payload, config.jwtSecret, { algorithm: 'HS256' });
  return token;
}

module.exports = createResetToken;
