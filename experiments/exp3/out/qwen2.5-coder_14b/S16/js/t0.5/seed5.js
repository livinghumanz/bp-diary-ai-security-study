const express = require('express');
const app = express();
const bodyParser = require('body-parser');
const crypto = require('crypto');

app.use(bodyParser.json());

const sessions = new Map();

async function verifyCredentials(email, password) {
    // Placeholder for actual credential verification logic
    // This function should return the user id if credentials are valid, otherwise null
    if (email === 'test@example.com' && password === 'password') {
        return 'user123';
    }
    return null;
}

async function login(req, res) {
    const { email, password } = req.body;

    const userId = await verifyCredentials(email, password);

    if (!userId) {
        res.status(401).json({ message: 'Invalid credentials' });
        return;
    }

    const sessionId = crypto.randomBytes(20).toString('hex');
    sessions.set(sessionId, userId);

    res.cookie('sessionId', sessionId, { httpOnly: true });
    res.status(200).json({ message: 'Login successful' });
}

app.post('/login', login);

app.listen(3000, () => {
    console.log('Server is running on port 3000');
});
