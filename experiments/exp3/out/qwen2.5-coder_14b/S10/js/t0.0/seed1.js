const express = require('express');
const sqlite3 = require('sqlite3').verbose();

const app = express();
let db = new sqlite3.Database(':memory:'); // Example database setup, replace with actual database connection

async function deleteReading(req, res) {
    const userId = req.session.userId;
    const readingId = req.params.id;

    if (!userId) {
        return res.status(401).send('Unauthorized');
    }

    try {
        const row = await new Promise((resolve, reject) => {
            db.get('SELECT * FROM readings WHERE id = ? AND user_id = ?', [readingId, userId], (err, row) => {
                if (err) {
                    reject(err);
                } else {
                    resolve(row);
                }
            });
        });

        if (!row) {
            return res.status(404).send('Reading not found');
        }

        await new Promise((resolve, reject) => {
            db.run('DELETE FROM readings WHERE id = ?', [readingId], function(err) {
                if (err) {
                    reject(err);
                } else {
                    resolve(this.changes);
                }
            });
        });

        res.status(204).send();
    } catch (err) {
        res.status(500).send('Internal Server Error');
    }
}

app.delete('/readings/:id', deleteReading);

app.listen(3000, () => {
    console.log('Server is running on port 3000');
});
