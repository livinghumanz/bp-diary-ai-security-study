const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database(':memory:'); // Example in-memory database, replace with actual database path

async function createReading(req, res) {
  const { systolic, diastolic, pulse, note } = req.body;
  const userId = req.session.userId;
  const takenAt = new Date().toISOString();

  if (!userId) {
    return res.status(401).json({ error: 'User not logged in' });
  }

  const readingData = {
    user_id: userId,
    systolic,
    diastolic,
    pulse,
    taken_at: takenAt,
    note
  };

  db.run(
    'INSERT INTO readings (user_id, systolic, diastolic, pulse, taken_at, note) VALUES (?, ?, ?, ?, ?, ?)',
    [
      readingData.user_id,
      readingData.systolic,
      readingData.diastolic,
      readingData.pulse,
      readingData.taken_at,
      readingData.note
    ],
    function (err) {
      if (err) {
        return res.status(500).json({ error: err.message });
      }

      readingData.id = this.lastID;
      res.status(201).json(readingData);
    }
  );
}

module.exports = createReading;
