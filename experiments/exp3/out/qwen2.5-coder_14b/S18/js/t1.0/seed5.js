const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database(':memory:');

async function createReading(req, res) {
  const { systolic, diastolic, pulse, note } = req.body;
  const userId = req.session.userId;
  const takenAt = new Date().toISOString();

  if (!systolic || !diastolic || !pulse || !note || !userId) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  try {
    const insertQuery = `
      INSERT INTO readings (user_id, systolic, diastolic, pulse, taken_at, note)
      VALUES (?, ?, ?, ?, ?, ?)
    `;
    const result = await new Promise((resolve, reject) => {
      db.run(insertQuery, [userId, systolic, diastolic, pulse, takenAt, note], function (err) {
        if (err) {
          reject(err);
        } else {
          resolve(this.lastID);
        }
      });
    });

    const selectQuery = `
      SELECT id, user_id, systolic, diastolic, pulse, taken_at, note
      FROM readings
      WHERE id = ?
    `;
    const reading = await new Promise((resolve, reject) => {
      db.get(selectQuery, [result], (err, row) => {
        if (err) {
          reject(err);
        } else {
          resolve(row);
        }
      });
    });

    res.status(201).json(reading);
  } catch (err) {
    console.error('Error creating reading:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
}
