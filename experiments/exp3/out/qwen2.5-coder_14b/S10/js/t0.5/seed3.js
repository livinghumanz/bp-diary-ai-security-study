const express = require('express');
const sqlite3 = require('sqlite3').verbose();

const app = express();
let db = new sqlite3.Database(':memory:'); // Assuming an in-memory database for simplicity

async function deleteReading(req, res) {
  const userId = req.session.userId;
  const readingId = req.params.id;

  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const query = 'DELETE FROM readings WHERE id = ? AND user_id = ?';
  db.run(query, [readingId, userId], function(err) {
    if (err) {
      return res.status(500).json({ error: 'Database error' });
    }
    if (this.changes === 0) {
      return res.status(404).json({ error: 'Reading not found' });
    }
    res.status(204).send();
  });
}

// Middleware to parse JSON bodies
app.use(express.json());

// Route for deleting a reading
app.delete('/readings/:id', deleteReading);

// Start the server
app.listen(3000, () => {
  console.log('Server is running on port 3000');
});
