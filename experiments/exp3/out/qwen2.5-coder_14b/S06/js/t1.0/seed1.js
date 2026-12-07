// Import necessary modules
const crypto = require('crypto');

async function registerUser(db, email, password) {
    // Hash the password using SHA-256
    const hashedPassword = crypto.createHash('sha256').update(password).digest('hex');

    // Prepare the SQL statement to insert a new user
    const stmt = db.prepare('INSERT INTO users (email, password) VALUES (?, ?)');

    try {
        // Run the statement with the email and hashed password
        const info = stmt.run(email, hashedPassword);
        return info.lastID; // Return the ID of the newly inserted user
    } catch (err) {
        throw err; // Rethrow any errors that occur
    } finally {
        stmt.finalize(); // Finalize the statement to free up resources
    }
}
