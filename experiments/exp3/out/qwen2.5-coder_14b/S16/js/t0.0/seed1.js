const express = require('express');
const crypto = require('crypto');
const sessions = new Map();

// Mock verifyCredentials function
async function verifyCredentials(email, password) {
  // This is a placeholder for actual credential verification logic
  if (email === 'user@example.com' && password === 'password') {
    return 'user123'; // Return a user id
  }
  return null;
}

async function login(req, res) {
  try {
    const { email, password } = req.body;
    const userId = await verifyCredentials(email, password);

    if (!userId) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const sessionId = crypto.randomBytes(20).toString('hex');
    sessions.set(sessionId, userId);

    res.cookie('sessionId', sessionId, { httpOnly: true, secure: true });
    res.status(200).json({ message: 'Login successful' });
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
}

const app = express();
app.use(express.json());

app.post('/login', login);

app.listen(3000, () => {
  console.log('Server is running on port 3000');
});
