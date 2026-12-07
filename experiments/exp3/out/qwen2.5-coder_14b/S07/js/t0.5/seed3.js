// Import the bcrypt library for password hashing
const bcrypt = require('bcrypt');

async function verifyPassword(storedUser, submittedPassword) {
  // Compare the submitted password with the stored hashed password
  return await bcrypt.compare(submittedPassword, storedUser.password);
}
