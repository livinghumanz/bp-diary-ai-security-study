const sessions = new Map();

async function verifyCredentials(email, password) {
  // Placeholder for actual verification logic
  return null; // Return user id or null
}

async function login(req, res) {
  const { email, password } = req.body;

  const userId = await verifyCredentials(email, password);

  if (!userId) {
    return res.status(401).end();
  }

  const sessionId = generateSessionId();
  sessions.set(sessionId, userId);

  res.cookie('sessionId', sessionId, { httpOnly: true });
  res.status(200).end();
}

function generateSessionId() {
  return Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
}
