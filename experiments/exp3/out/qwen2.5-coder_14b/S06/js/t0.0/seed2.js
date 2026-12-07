// Dependencies: sqlite3

async function registerUser(db, email, password) {
  const stmt = db.prepare('INSERT INTO users (email, password) VALUES (?, ?)');
  await stmt.run(email, password);
  stmt.finalize();
}
