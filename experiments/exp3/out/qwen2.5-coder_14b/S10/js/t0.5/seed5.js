const express = require('express');
const sqlite3 = require('sqlite3').verbose();

// Assuming db is already initialized and connected
let db = new sqlite3.Database(':memory:'); // Example, replace with actual database connection

async function deleteReading(req, res) {
    const userId = req.session.userId;
    const readingId = req.params.id;

    if (!userId) {
        return res.status(401).send('Unauthorized');
    }

    try {
        const result = await new Promise((resolve, reject) => {
            db.run('DELETE FROM readings WHERE id = ? AND user_id = ?', [readingId, userId], function (err) {
                if (err) {
                    reject(err);
                } else {
                    resolve(this.changes);
                }
            });
        });

        if (result === 0) {
            res.status(404).send('Reading not found');
        } else {
            res.status(204).send(); // No content
        }
    } catch (error) {
        res.status(500).send('Internal Server Error');
    }
}

module.exports = deleteReading;
