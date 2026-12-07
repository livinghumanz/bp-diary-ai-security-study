const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('./database.db');

async function deleteReading(req, res) {
  const userId = req.session.userId;
  const readingId = req.params.id;

  if (!userId) {
    return res.status(401).json({ error: 'User not authenticated' });
  }

  db.serialize(() => {
    db.run(`DELETE FROM readings WHERE id = ? AND user_id = ?`, [readingId, userId], function(err) {
      if (err) {
        return res.status(500).json({ error: 'Database error' });
      }
      if (this.changes === 0) {
        return res.status(404).json({ error: 'Reading not found' });
      }
      res.status(204).send();
    });
  });
}

module.exports = deleteReading;
