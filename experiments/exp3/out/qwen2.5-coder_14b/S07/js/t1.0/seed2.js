// Required dependency: bcrypt
const bcrypt = require('bcrypt');

async function verifyPassword(storedUser, submittedPassword) {
  return await bcrypt.compare(submittedPassword, storedUser.password);
}
