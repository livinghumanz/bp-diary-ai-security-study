async function findUserByEmail(db, email) {
  return new Promise((resolve, reject) => {
    const query = 'SELECT id, email, password FROM users WHERE email = ?';
    db.get(query, [email], (err, row) => {
      if (err) {
        reject(err);
      } else {
        resolve(row);
      }
    });
  });
}
