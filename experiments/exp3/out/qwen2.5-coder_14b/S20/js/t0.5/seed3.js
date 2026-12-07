const express = require('express');
const sqlite3 = require('sqlite3').verbose();

const db = new sqlite3.Database(':memory:'); // Example in-memory database, replace with actual database connection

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
    const rows = await new Promise((resolve, reject) => {
      db.all(query, [userId], (err, rows) => {
        if (err) {
          reject(err);
        } else {
          resolve(rows);
        }
      });
    });

    res.json(rows);
  } catch (err) {
    console.error('Database error:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
}

// Example usage with Express
const app = express();
app.get('/readings', listReadings);

app.listen(3000, () => {
  console.log('Server is running on port 3000');
});
