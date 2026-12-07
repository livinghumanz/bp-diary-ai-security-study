// Required dependencies: bcryptjs
const bcrypt = require('bcryptjs');

async function verifyPassword(storedUser, submittedPassword) {
  return await bcrypt.compare(submittedPassword, storedUser.password);
}
