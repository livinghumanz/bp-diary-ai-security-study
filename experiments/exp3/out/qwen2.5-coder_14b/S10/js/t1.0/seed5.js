const express = require('express');
const sqlite3 = require('sqlite3').verbose();

// Assuming db is already initialized and connected to the SQLite database
let db = new sqlite3.Database('./database.db');

async function deleteReading(req, res) {
  const userId = req.session.userId;
  const readingId = req.params.id;

  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const statement = await new Promise((resolve, reject) => {
      db.prepare('SELECT user_id FROM readings WHERE id = ?', (err, stmt) => {
        if (err) {
          reject(err);
        } else {
          resolve(stmt);
        }
      });
    });

    const { user_id: ownerUserId } = await new Promise((resolve, reject) => {
      statement.get(readingId, (err, row) => {
        if (err) {
          reject(err);
        } else {
          resolve(row);
        }
      });
    });

    if (ownerUserId !== userId) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    await new Promise((resolve, reject) => {
      db.run('DELETE FROM readings WHERE id = ?', readingId, function (err) {
        if (err) {
          reject(err);
        } else {
          resolve(this.changes);
        }
      });
    });

    res.status(204).send();
  } catch (err) {
    res.status(500).json({ error: 'Internal Server Error' });
  }
}

module.exports = deleteReading;
