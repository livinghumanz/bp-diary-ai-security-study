const sqlite3 = require('sqlite3').verbose();

async function createReading(req, res) {
  const { systolic, diastolic, pulse, note } = req.body;
  const userId = req.session.userId;
  const takenAt = new Date().toISOString();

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
  } catch (err) {
    res.status(500).json({ error: 'Failed to create reading', details: err.message });
  }
}
