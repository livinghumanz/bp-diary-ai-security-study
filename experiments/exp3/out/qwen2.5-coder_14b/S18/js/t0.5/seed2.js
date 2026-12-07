const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database(':memory:'); // Assuming an in-memory database for simplicity

async function createReading(req, res) {
  const { systolic, diastolic, pulse, note } = req.body;
  const userId = req.session.userId;
  const takenAt = new Date().toISOString();

  if (!systolic || !diastolic || !pulse || !userId) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  const sql = `
    INSERT INTO readings (user_id, systolic, diastolic, pulse, taken_at, note)
    VALUES (?, ?, ?, ?, ?, ?)
  `;

  try {
    await new Promise((resolve, reject) => {
      db.run(sql, [userId, systolic, diastolic, pulse, takenAt, note], function(err) {
        if (err) {
          reject(err);
        } else {
          resolve(this.lastID);
        }
      });
    });

    const insertedReading = {
      id: this.lastID,
      user_id: userId,
      systolic,
      diastolic,
      pulse,
      taken_at: takenAt,
      note
    };

    res.status(201).json(insertedReading);
  } catch (error) {
    res.status(500).json({ error: 'Failed to create reading' });
  }
}

module.exports = createReading;
