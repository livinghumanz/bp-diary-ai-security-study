const bcrypt = require('bcryptjs'); // bcrypt is used for password hashing

async function verifyPassword(storedUser, submittedPassword) {
  const isMatch = await bcrypt.compare(submittedPassword, storedUser.password);
  return isMatch;
}
