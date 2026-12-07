const sqlite3 = require('sqlite3').verbose();

// Assume db is already initialized and open
const db = new sqlite3.Database(':memory:');

async function deleteReading(req, res) {
  const userId = req.session.userId;
  const readingId = req.params.id;

  if (!userId || !readingId) {
    return res.status(400).send('User ID or Reading ID is missing');
  }

  db.serialize(() => {
    db.run('DELETE FROM readings WHERE id = ? AND user_id = ?', [readingId, userId], function (err) {
      if (err) {
        return res.status(500).send('Error deleting reading');
      }

      if (this.changes === 0) {
        return res.status(404).send('Reading not found');
      }

      res.status(204).send();
    });
  });
}
