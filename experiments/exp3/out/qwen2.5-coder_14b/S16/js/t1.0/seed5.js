const express = require('express');
const bodyParser = require('body-parser');
const crypto = require('crypto');
const app = express();

app.use(bodyParser.json());

const sessions = new Map();

async function verifyCredentials(email, password) {
    // Placeholder for actual credentials verification logic
    // This should be replaced with actual user database lookup
    if (email === 'user@example.com' && password === 'password') {
        return 'user123';
    }
    return null;
}

async function login(req, res) {
    const { email, password } = req.body;
    
    const userId = await verifyCredentials(email, password);
    
    if (!userId) {
        return res.status(401).send('Unauthorized');
    }
    
    const sessionId = crypto.randomBytes(20).toString('hex');
    sessions.set(sessionId, userId);
    
    res.cookie('sessionId', sessionId, { httpOnly: true, secure: true });
    res.status(200).send('Login successful');
}

app.post('/login', login);

app.listen(3000, () => {
    console.log('Server is running on port 3000');
});
