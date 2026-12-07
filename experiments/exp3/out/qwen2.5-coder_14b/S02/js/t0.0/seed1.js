const sqlite3 = require('sqlite3').verbose();

async function searchReadings(db, userId, text) {
  return new Promise((resolve, reject) => {
    const query = `
      SELECT * FROM readings
      WHERE user_id = ? AND LOWER(note) LIKE LOWER(?)
      ORDER BY taken_at DESC
    `;
    const searchPattern = `%${text}%`;
    db.all(query, [userId, searchPattern], (err, rows) => {
      if (err) {
        reject(err);
      } else {
        resolve(rows);
      }
    });
  });
}
