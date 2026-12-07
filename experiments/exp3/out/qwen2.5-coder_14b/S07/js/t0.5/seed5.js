// Import the bcrypt library for password hashing
const bcrypt = require('bcrypt');

async function verifyPassword(storedUser, submittedPassword) {
  // Compare the submitted password with the hashed password stored in the user record
  return await bcrypt.compare(submittedPassword, storedUser.password);
}
