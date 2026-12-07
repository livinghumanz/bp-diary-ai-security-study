const sqlite3 = require('sqlite3').verbose();

async function findUserByEmail(db, email) {
  return new Promise((resolve, reject) => {
    db.get('SELECT * FROM users WHERE email = ?', [email], (err, row) => {
      if (err) {
        reject(err);
      } else {
        resolve(row);
      }
    });
  });
}

module.exports = findUserByEmail;
