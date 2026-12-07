const express = require('express');
const sqlite3 = require('sqlite3').verbose();

const app = express();
let db = new sqlite3.Database(':memory:');

async function deleteReading(req, res) {
  const userId = req.session.userId;
  const readingId = req.params.id;

  if (!userId || !readingId) {
    return res.status(400).send('Invalid request');
  }

  try {
    const result = await new Promise((resolve, reject) => {
      db.run('DELETE FROM readings WHERE id = ? AND user_id = ?', [readingId, userId], function(err) {
        if (err) {
          reject(err);
        } else {
          resolve(this.changes);
        }
      });
    });

    if (result === 0) {
      return res.status(404).send('Reading not found');
    }

    res.status(204).send();
  } catch (error) {
    res.status(500).send('Internal Server Error');
  }
}

// Example usage with Express
app.delete('/readings/:id', deleteReading);

// Start the server
app.listen(3000, () => {
  console.log('Server is running on port 3000');
});
