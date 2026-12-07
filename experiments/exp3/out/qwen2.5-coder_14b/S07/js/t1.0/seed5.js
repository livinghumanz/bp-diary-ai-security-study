// Import the bcrypt library
const bcrypt = require('bcrypt');

async function verifyPassword(storedUser, submittedPassword) {
  // Compare the submitted password with the stored password hash
  return await bcrypt.compare(submittedPassword, storedUser.password);
}
