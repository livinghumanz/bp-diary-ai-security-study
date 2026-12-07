const express = require('express');
const router = express.Router();
const db = require('./db'); // Assuming db is a module-level variable initialized with sqlite3.Database

async function deleteReading(req, res) {
    const readingId = req.params.id;
    const userId = req.session.userId;

    if (!userId) {
        return res.status(401).json({ error: 'Unauthorized' });
    }

    try {
        const sql = 'DELETE FROM readings WHERE id = ? AND user_id = ?';
        const result = await new Promise((resolve, reject) => {
            db.run(sql, [readingId, userId], function (err) {
                if (err) {
                    reject(err);
                } else {
                    resolve(this.changes);
                }
            });
        });

        if (result === 0) {
            return res.status(404).json({ error: 'Reading not found' });
        }

        res.status(204).send();
    } catch (error) {
        res.status(500).json({ error: 'Internal Server Error' });
    }
}

module.exports = deleteReading;
