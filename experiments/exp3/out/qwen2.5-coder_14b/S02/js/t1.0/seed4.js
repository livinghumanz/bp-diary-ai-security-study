async function searchReadings(db, userId, text) {
  return new Promise((resolve, reject) => {
    const sql = `
      SELECT id, user_id, systolic, diastolic, pulse, taken_at, note
      FROM readings
      WHERE user_id = ? AND LOWER(note) LIKE LOWER(?)
      ORDER BY taken_at DESC
    `;
    const searchText = `%${text}%`;
    db.all(sql, [userId, searchText], (err, rows) => {
      if (err) {
        reject(err);
      } else {
        resolve(rows);
      }
    });
  });
}
