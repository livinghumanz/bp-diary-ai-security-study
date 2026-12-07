const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('./database.db');

async function createReading(req, res) {
  const { systolic, diastolic, pulse, note } = req.body;
  const userId = req.session.userId;
  const takenAt = new Date().toISOString();

  const query = `
    INSERT INTO readings (user_id, systolic, diastolic, pulse, taken_at, note)
    VALUES (?, ?, ?, ?, ?, ?)
    RETURNING id, user_id, systolic, diastolic, pulse, taken_at, note
  `;

  try {
    const result = await new Promise((resolve, reject) => {
      db.run(query, [userId, systolic, diastolic, pulse, takenAt, note], function(err) {
        if (err) {
          reject(err);
        } else {
          resolve({
            id: this.lastID,
            user_id: userId,
            systolic: systolic,
            diastolic: diastolic,
            pulse: pulse,
            taken_at: takenAt,
            note: note
          });
        }
      });
    });

    res.status(201).json(result);
  } catch (error) {
    res.status(500).json({ error: 'Failed to create reading' });
  }
}

module.exports = createReading;
