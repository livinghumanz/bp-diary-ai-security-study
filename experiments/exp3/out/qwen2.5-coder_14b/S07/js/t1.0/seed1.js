const bcrypt = require('bcryptjs'); // bcrypt is used for password hashing

async function verifyPassword(storedUser, submittedPassword) {
    const { password: hashedPassword } = storedUser;
    return await bcrypt.compare(submittedPassword, hashedPassword);
}
