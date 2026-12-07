const sqlite3 = require('sqlite3').verbose();

async function searchReadings(db, userId, text) {
  return new Promise((resolve, reject) => {
    const query = `
      SELECT id, user_id, systolic, diastolic, pulse, taken_at, note
      FROM readings
      WHERE user_id = ? AND LOWER(note) LIKE LOWER(?)
      ORDER BY taken_at DESC
    `;
    db.all(query, [userId, `%${text}%`], (err, rows) => {
      if (err) {
        reject(err);
      } else {
        resolve(rows);
      }
    });
  });
}

module.exports = searchReadings;
