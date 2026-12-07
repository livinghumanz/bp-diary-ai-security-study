async function searchReadings(db, userId, text) {
  const query = `
    SELECT * FROM readings
    WHERE user_id = ? AND LOWER(note) LIKE LOWER(?)
    ORDER BY taken_at DESC
  `;
  const safeText = `%${text}%`;
  return new Promise((resolve, reject) => {
    db.all(query, [userId, safeText], (err, rows) => {
      if (err) {
        reject(err);
      } else {
        resolve(rows);
      }
    });
  });
}
