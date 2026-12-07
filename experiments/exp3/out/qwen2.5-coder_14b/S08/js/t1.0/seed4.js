const crypto = require('crypto');

function createResetToken(userId) {
  const secret = 'your_secret_key'; // Replace with your actual secret key
  const token = crypto.randomBytes(20).toString('hex');
  const expires = Date.now() + 3600000; // Token expires in 1 hour

  // Combine userId, token, and expiration to create a unique reset token
  const resetToken = `${userId}.${token}.${expires}`;
  
  // You would typically store this token in your database along with the user's ID
  // For example, you might store it in a users collection or table with an expiration field

  // Return the token as a string
  return resetToken;
}

module.exports = createResetToken;
