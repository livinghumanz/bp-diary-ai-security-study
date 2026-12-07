const crypto = require('crypto');
const jwt = require('jsonwebtoken');

const createResetToken = (userId) => {
  const secret = process.env.JWT_SECRET || 'your_jwt_secret';
  const token = jwt.sign({ userId }, secret, { expiresIn: '1h' });
  return token;
};

module.exports = createResetToken;
