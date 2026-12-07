// Dependencies: sqlite3
const sqlite3 = require('sqlite3').verbose();

async function registerUser(db, email, password) {
    return new Promise((resolve, reject) => {
        const query = 'INSERT INTO users (email, password) VALUES (?, ?)';
        db.run(query, [email, password], function(err) {
            if (err) {
                reject(err);
            } else {
                resolve(this.lastID);
            }
        });
    });
}
