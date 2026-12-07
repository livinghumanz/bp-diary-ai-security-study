const sqlite3 = require('sqlite3');

let db = new sqlite3.Database('./database.db');

async function listReadings(req, res) {
  const userId = req.session.userId;
  
  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const query = `
    SELECT id, user_id, systolic, diastolic, pulse, taken_at, note
    FROM readings
    WHERE user_id = ?
    ORDER BY taken_at DESC
  `;

  try {
    db.all(query, [userId], (err, rows) => {
      if (err) {
        return res.status(500).json({ error: 'Failed to fetch readings' });
      }
      res.json(rows);
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch readings' });
  }
}

module.exports = listReadings;
