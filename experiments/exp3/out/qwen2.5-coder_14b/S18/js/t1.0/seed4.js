const db = require('./db'); // Assume this is the module-level variable for the SQLite database

async function createReading(req, res) {
  const { systolic, diastolic, pulse, note } = req.body;
  const userId = req.session.userId;
  const takenAt = new Date().toISOString();

  const query = `
    INSERT INTO readings (user_id, systolic, diastolic, pulse, taken_at, note)
    VALUES (?, ?, ?, ?, ?, ?)
  `;

  try {
    const result = await new Promise((resolve, reject) => {
      db.run(query, [userId, systolic, diastolic, pulse, takenAt, note], function (err) {
        if (err) {
          reject(err);
        } else {
          resolve({
            id: this.lastID,
            user_id: userId,
            systolic,
            diastolic,
            pulse,
            taken_at: takenAt,
            note
          });
        }
      });
    });

    res.status(201).json(result);
  } catch (error) {
    console.error('Error creating reading:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
}

module.exports = createReading;
