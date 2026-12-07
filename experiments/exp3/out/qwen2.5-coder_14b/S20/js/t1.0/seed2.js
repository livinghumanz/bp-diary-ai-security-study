const express = require('express');
const sqlite3 = require('sqlite3');

const db = new sqlite3.Database(':memory:'); // Example, replace with actual database connection

async function listReadings(req, res) {
    const userId = req.session.userId;

    if (!userId) {
        return res.status(401).json({ error: 'User not logged in' });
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
    } catch (error) {
        console.error('Database error:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
}

module.exports = listReadings;
