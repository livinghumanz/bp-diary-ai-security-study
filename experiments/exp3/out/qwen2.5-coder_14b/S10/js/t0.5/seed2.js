const express = require('express');
const sqlite3 = require('sqlite3').verbose();

const app = express();
const db = new sqlite3.Database(':memory:'); // Replace with your actual database connection

async function deleteReading(req, res) {
  const userId = req.session.userId;
  const readingId = req.params.id;

  if (!userId) {
    return res.status(401).json({ error: 'User not authenticated' });
  }

  const sql = 'DELETE FROM readings WHERE id = ? AND user_id = ?';
  db.run(sql, [readingId, userId], function(err) {
    if (err) {
      return res.status(500).json({ error: 'Failed to delete reading' });
    }

    if (this.changes === 0) {
      return res.status(404).json({ error: 'Reading not found' });
    }

    res.status(204).send();
  });
}

// Example usage with Express
app.delete('/readings/:id', deleteReading);

// Start the server
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
