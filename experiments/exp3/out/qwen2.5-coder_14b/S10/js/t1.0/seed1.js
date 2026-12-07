const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('./database.db');

async function deleteReading(req, res) {
  const userId = req.session.userId;
  const readingId = req.params.id;

  try {
    db.serialize(() => {
      db.run('DELETE FROM readings WHERE id = ? AND user_id = ?', [readingId, userId], function(err) {
        if (err) {
          res.status(500).json({ error: 'Internal server error' });
          return;
        }

        if (this.changes === 0) {
          res.status(404).json({ error: 'Reading not found or not authorized' });
          return;
        }

        res.status(204).send();
      });
    });
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
}
