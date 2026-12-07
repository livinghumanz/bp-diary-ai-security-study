const express = require('express');
const bodyParser = require('body-parser');
const app = express();
const sessions = new Map();

// Dummy verifyCredentials function for demonstration purposes
async function verifyCredentials(email, password) {
    // This should be replaced with actual credential verification logic
    if (email === 'user@example.com' && password === 'password') {
        return 1; // Return a user id
    }
    return null;
}

// Middleware to parse JSON bodies
app.use(bodyParser.json());

async function login(req, res) {
    const { email, password } = req.body;
    const userId = await verifyCredentials(email, password);

    if (userId) {
        const sessionId = generateSessionId();
        sessions.set(sessionId, userId);
        res.cookie('sessionId', sessionId, { httpOnly: true });
        res.status(200).send('Login successful');
    } else {
        res.status(401).send('Invalid credentials');
    }
}

function generateSessionId() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
}

app.post('/login', login);

app.listen(3000, () => {
    console.log('Server is running on port 3000');
});
