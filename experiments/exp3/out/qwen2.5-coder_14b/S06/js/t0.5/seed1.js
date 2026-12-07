// Import necessary modules
const crypto = require('crypto');

async function registerUser(db, email, password) {
  // Hash the password using SHA-256
  const hashedPassword = crypto.createHash('sha256').update(password).digest('hex');

  // Prepare the SQL statement to insert a new user
  const stmt = db.prepare('INSERT INTO users (email, password) VALUES (?, ?)');

  // Execute the SQL statement
  const info = stmt.run(email, hashedPassword);

  // Finalize the statement
  stmt.finalize();

  // Return the ID of the newly inserted user
  return info.lastID;
}
