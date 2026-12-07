const sqlite3 = require('sqlite3').verbose();

async function registerUser(db, email, password) {
  return new Promise((resolve, reject) => {
    const stmt = db.prepare('INSERT INTO users (email, password) VALUES (?, ?)');
    stmt.run(email, password, function(err) {
      if (err) {
        reject(err);
      } else {
        resolve(this.lastID);
      }
    });
    stmt.finalize();
  });
}
