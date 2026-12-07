const express = require('express');
const sqlite3 = require('sqlite3').verbose();

const app = express();
const db = new sqlite3.Database(':memory:'); // Replace with your actual database connection

async function listReadings(req, res) {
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
      console.error('Database error:', err);
      return res.status(500).json({ error: 'Internal Server Error' });
    }

    res.json(rows);
  });
}

app.get('/readings', listReadings);

app.listen(3000, () => {
  console.log('Server is running on port 3000');
});
