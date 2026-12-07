const express = require('express');
const sqlite3 = require('sqlite3').verbose();

// Assume db is already initialized and connected
const db = new sqlite3.Database(':memory:'); // Replace with actual database connection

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
        console.error('Database error:', err);
        return res.status(500).json({ error: 'Database error' });
      }
      res.json(rows);
    });
  } catch (error) {
    console.error('Unexpected error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

const app = express();
app.get('/readings', listReadings);

// Start the server
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
