// Required dependencies: sqlite3

const crypto = require('crypto');

async function registerUser(db, email, password) {
  const hashedPassword = crypto.createHash('sha256').update(password).digest('hex');
  const query = 'INSERT INTO users (email, password) VALUES (?, ?)';
  const values = [email, hashedPassword];

  try {
    await new Promise((resolve, reject) => {
      db.run(query, values, function(err) {
        if (err) {
          reject(err);
        } else {
          resolve(this.lastID);
        }
      });
    });
  } catch (error) {
    throw new Error('Failed to register user: ' + error.message);
  }
}
