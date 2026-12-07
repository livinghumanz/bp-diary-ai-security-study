const { promisify } = require('util');
const sqlite3 = require('sqlite3').verbose();

// Assuming db is already defined and open

async function createReading(req, res) {
  const { systolic, diastolic, pulse, note } = req.body;
  const userId = req.session.userId;
  const takenAt = new Date().toISOString();

  const insert = promisify(db.run).bind(db);
  const get = promisify(db.get).bind(db);

  try {
    await insert(`
      INSERT INTO readings (user_id, systolic, diastolic, pulse, taken_at, note)
      VALUES (?, ?, ?, ?, ?, ?)
    `, userId, systolic, diastolic, pulse, takenAt, note);

    const lastId = this.lastID;
    const reading = await get(`
      SELECT id, user_id, systolic, diastolic, pulse, taken_at, note
      FROM readings
      WHERE id = ?
    `, lastId);

    res.status(201).json(reading);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to create reading' });
  }
}

module.exports = createReading;
