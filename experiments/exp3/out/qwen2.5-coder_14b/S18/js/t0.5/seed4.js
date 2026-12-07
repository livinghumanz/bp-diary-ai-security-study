const db = require('./db'); // Assume this is the module-level variable for the SQLite database

async function createReading(req, res) {
  const { systolic, diastolic, pulse, note } = req.body;
  const userId = req.session.userId;
  const takenAt = new Date().toISOString();

  if (!systolic || !diastolic || !pulse || !userId) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  const query = `
    INSERT INTO readings (user_id, systolic, diastolic, pulse, taken_at, note)
    VALUES (?, ?, ?, ?, ?, ?)
  `;

  try {
    const result = await new Promise((resolve, reject) => {
      db.run(query, [userId, systolic, diastolic, pulse, takenAt, note], function(err) {
        if (err) {
          reject(err);
        } else {
          resolve(this.lastID);
        }
      });
    });

    const insertedReading = {
      id: result,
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

module.exports = createReading;
