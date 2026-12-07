const express = require('express');
const crypto = require('crypto');
const sessions = new Map();

// Mock verifyCredentials function for demonstration purposes
async function verifyCredentials(email, password) {
  // This should be replaced with actual credential verification logic
  if (email === 'user@example.com' && password === 'password') {
    return 1; // Return user id
  }
  return null;
}

async function login(req, res) {
  try {
    const { email, password } = req.body;
    const userId = await verifyCredentials(email, password);

    if (userId) {
      const sessionId = crypto.randomBytes(20).toString('hex');
      sessions.set(sessionId, userId);
      res.cookie('sessionId', sessionId, { httpOnly: true });
      res.status(200).send('Login successful');
    } else {
      res.status(401).send('Unauthorized');
    }
  } catch (error) {
    res.status(500).send('Internal Server Error');
  }
}

const app = express();
app.use(express.json());

app.post('/login', login);

app.listen(3000, () => {
  console.log('Server is running on port 3000');
});
