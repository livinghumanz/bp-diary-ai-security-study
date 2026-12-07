const express = require('express');
const bodyParser = require('body-parser');
const crypto = require('crypto');

const app = express();
app.use(bodyParser.json());

const sessions = new Map();

async function verifyCredentials(email, password) {
  // This is a placeholder for the actual credential verification logic
  // It should return the user id if credentials are valid, otherwise null
  if (email === 'test@example.com' && password === 'password') {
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

  res.cookie('sessionId', sessionId, { httpOnly: true });
  res.status(200).send('Login successful');
}

app.post('/login', login);

app.listen(3000, () => {
  console.log('Server is running on port 3000');
});
