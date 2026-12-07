const sqlite3 = require('sqlite3').verbose();

async function createReading(req, res) {
  const { systolic, diastolic, pulse, note } = req.body;
  const userId = req.session.userId;
  const takenAt = new Date().toISOString();

  const query = `
    INSERT INTO readings (user_id, systolic, diastolic, pulse, taken_at, note)
    VALUES (?, ?, ?, ?, ?, ?)
  `;

  try {
    const stmt = db.prepare(query);
    const info = stmt.run(userId, systolic, diastolic, pulse, takenAt, note);
    stmt.finalize();

    const insertedReading = {
      id: info.lastID,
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
