const { v4: uuidv4 } = require('uuid');
const moment = require('moment');

async function createReading(req, res) {
  const { systolic, diastolic, pulse, note } = req.body;
  const userId = req.session.userId;
  const takenAt = moment().toISOString();

  if (!userId || !systolic || !diastolic || !pulse) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  const readingId = uuidv4();

  const query = `
    INSERT INTO readings (id, user_id, systolic, diastolic, pulse, taken_at, note)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `;

  try {
    await new Promise((resolve, reject) => {
      db.run(
        query,
        [readingId, userId, systolic, diastolic, pulse, takenAt, note],
        function (err) {
          if (err) {
            return reject(err);
          }
          resolve();
        }
      );
    });

    res.status(201).json({
      id: readingId,
      user_id: userId,
      systolic,
      diastolic,
      pulse,
      taken_at: takenAt,
      note,
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to create reading' });
  }
}

module.exports = createReading;
