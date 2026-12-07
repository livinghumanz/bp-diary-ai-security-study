const express = require('express');
const sqlite3 = require('sqlite3').verbose();

const db = new sqlite3.Database(':memory:'); // Example in-memory database, replace with actual database connection

async function listReadings(req, res) {
  try {
    const userId = req.session.userId;
    if (!userId) {
      return res.status(401).json({ error: 'User not logged in' });
    }

    const query = `
      SELECT id, user_id, systolic, diastolic, pulse, taken_at, note
      FROM readings
      WHERE user_id = ?
      ORDER BY taken_at DESC
    `;

    db.all(query, [userId], (err, rows) => {
      if (err) {
        return res.status(500).json({ error: 'Database error' });
      }
      res.json(rows);
    });
  } catch (error) {
    res.status(500).json({ error: 'Server error' });
  }
}

const app = express();
app.get('/readings', listReadings);

app.listen(3000, () => {
  console.log('Server is running on port 3000');
});
