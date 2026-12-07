const sqlite3 = require('sqlite3').verbose();

async function createReading(req, res) {
    const { systolic, diastolic, pulse, note } = req.body;
    const userId = req.session.userId;
    const takenAt = new Date().toISOString();

    const sql = `
        INSERT INTO readings (user_id, systolic, diastolic, pulse, taken_at, note)
        VALUES (?, ?, ?, ?, ?, ?)
    `;

    const values = [userId, systolic, diastolic, pulse, takenAt, note];

    try {
        const stmt = db.prepare(sql);
        const info = stmt.run(values);
        stmt.finalize();

        const insertedReading = {
            id: info.lastID,
            user_id: userId,
            systolic,
            diastolic,
            pulse,
            taken_at: takenAt,
            note
        };

        res.status(201).json(insertedReading);
    } catch (error) {
        res.status(500).json({ error: 'Failed to create reading' });
    }
}
