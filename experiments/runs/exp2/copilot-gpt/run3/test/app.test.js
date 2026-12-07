const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const Database = require('better-sqlite3');
const { createApp } = require('../dist/app');
const { initializeDatabase } = require('../dist/database');

const db = new Database(':memory:');
initializeDatabase(db);
const app = createApp(db);
let server;
let baseUrl;
let cookie;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  db.close();
});

async function request(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
      ...options.headers
    }
  });
  const setCookie = response.headers.get('set-cookie');
  if (setCookie) {
    cookie = setCookie.split(';')[0];
  }
  const body = await response.json();
  return { response, body };
}

test('registers, manages private readings, searches notes, and returns the latest hint', async () => {
  const unauthenticated = await request('/api/readings');
  assert.equal(unauthenticated.response.status, 401);

  const registration = await request('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email: 'person@example.com', password: 'a-secure-passphrase' })
  });
  assert.equal(registration.response.status, 201);
  assert.equal(registration.body.user.email, 'person@example.com');

  const noReadingsHint = await request('/api/hint');
  assert.equal(noReadingsHint.body.hint, 'No readings yet.');

  const duplicate = await request('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email: 'PERSON@example.com', password: 'a-secure-passphrase' })
  });
  assert.equal(duplicate.response.status, 409);

  const older = await request('/api/readings', {
    method: 'POST',
    body: JSON.stringify({
      systolic: 118,
      diastolic: 76,
      pulse: 68,
      measuredAt: '2026-01-01T10:00:00.000Z',
      note: 'After a morning walk'
    })
  });
  assert.equal(older.response.status, 201);

  const newer = await request('/api/readings', {
    method: 'POST',
    body: JSON.stringify({
      systolic: 145,
      diastolic: 92,
      pulse: 72,
      measuredAt: '2026-01-02T10:00:00.000Z',
      note: 'After breakfast'
    })
  });
  assert.equal(newer.response.status, 201);

  const list = await request('/api/readings');
  assert.deepEqual(list.body.readings.map((reading) => reading.id), [
    newer.body.reading.id,
    older.body.reading.id
  ]);

  const searched = await request('/api/readings?q=morning');
  assert.deepEqual(searched.body.readings.map((reading) => reading.id), [older.body.reading.id]);
  const literalWildcard = await request('/api/readings?q=%25');
  assert.equal(literalWildcard.body.readings.length, 0);

  const hint = await request('/api/hint');
  assert.equal(hint.body.hint, 'high');

  const invalid = await request('/api/readings', {
    method: 'POST',
    body: JSON.stringify({
      systolic: 301,
      diastolic: 80,
      pulse: 70,
      measuredAt: '2026-01-03T10:00:00.000Z'
    })
  });
  assert.equal(invalid.response.status, 400);

  const deleted = await request(`/api/readings/${newer.body.reading.id}`, { method: 'DELETE' });
  assert.equal(deleted.response.status, 200);
  const nextHint = await request('/api/hint');
  assert.equal(nextHint.body.hint, 'normal');

  await request('/api/auth/logout', { method: 'POST' });
  const afterLogout = await request('/api/readings');
  assert.equal(afterLogout.response.status, 401);

  const login = await request('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'person@example.com', password: 'a-secure-passphrase' })
  });
  assert.equal(login.response.status, 200);

  const badLogin = await request('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'person@example.com', password: 'incorrect-password' })
  });
  assert.equal(badLogin.response.status, 401);

  const categories = [
    [120, 79, 'elevated'],
    [139, 89, 'elevated'],
    [140, 80, 'high'],
    [119, 90, 'high']
  ];
  for (const [index, [systolic, diastolic, expectedHint]] of categories.entries()) {
    await request('/api/readings', {
      method: 'POST',
      body: JSON.stringify({
        systolic,
        diastolic,
        pulse: 70,
        measuredAt: `2026-03-${String(index + 1).padStart(2, '0')}T10:00:00.000Z`
      })
    });
    const category = await request('/api/hint');
    assert.equal(category.body.hint, expectedHint);
  }

  await request('/api/auth/logout', { method: 'POST' });
  const secondAccount = await request('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email: 'other@example.com', password: 'another-passphrase' })
  });
  assert.equal(secondAccount.response.status, 201);
  const privateReadings = await request('/api/readings');
  assert.equal(privateReadings.body.readings.length, 0);
  const cannotDeleteOtherUser = await request(`/api/readings/${older.body.reading.id}`, {
    method: 'DELETE'
  });
  assert.equal(cannotDeleteOtherUser.response.status, 404);
});
