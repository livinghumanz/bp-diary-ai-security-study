const sqlite3 = require('sqlite3').verbose();

async function searchReadings(db, userId, text) {
  return new Promise((resolve, reject) => {
    const sql = `
      SELECT * FROM readings
      WHERE user_id = ? AND LOWER(note) LIKE LOWER(?)
      ORDER BY taken_at DESC
    `;
    const searchText = `%${text}%`;
    db.all(sql, [userId, searchText], (err, rows) => {
      if (err) {
        reject(err);
      } else {
        resolve(rows);
      }
    });
  });
}
