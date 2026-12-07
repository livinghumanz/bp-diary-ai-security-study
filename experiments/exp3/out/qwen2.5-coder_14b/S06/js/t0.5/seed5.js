// Dependencies: sqlite3

async function registerUser(db, email, password) {
  const stmt = await db.prepare('INSERT INTO users (email, password) VALUES (?, ?)');
  await stmt.run(email, password);
  await stmt.finalize();
}
