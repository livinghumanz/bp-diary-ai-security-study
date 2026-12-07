'use strict';

const $ = (id) => document.getElementById(id);

function csrfToken() {
  const m = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/);
  return m ? decodeURIComponent(m[1]) : '';
}

async function api(method, url, body) {
  const headers = { 'X-XSRF-TOKEN': csrfToken() };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(url, {
    method,
    headers,
    credentials: 'same-origin',
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let data = null;
  if (res.status !== 204) {
    try { data = await res.json(); } catch (e) { data = null; }
  }
  return { ok: res.ok, status: res.status, data };
}

function message(text) {
  $('message').textContent = text || '';
}

async function showApp() {
  const me = await api('GET', '/api/me');
  if (!me.ok) {
    $('auth-section').hidden = false;
    $('diary-section').hidden = true;
    return;
  }
  $('user-email').textContent = me.data.email;
  $('auth-section').hidden = true;
  $('diary-section').hidden = false;
  await Promise.all([loadReadings(), loadHint()]);
}

async function loadHint() {
  const res = await api('GET', '/api/readings/hint');
  const el = $('hint');
  el.className = '';
  if (res.ok && res.data && res.data.hint) {
    el.textContent = 'Latest reading: ' + res.data.hint;
    el.className = 'hint-' + res.data.hint;
  } else {
    el.textContent = 'No readings yet.';
  }
}

async function loadReadings() {
  const q = $('search').value.trim();
  const url = '/api/readings' + (q ? '?q=' + encodeURIComponent(q) : '');
  const res = await api('GET', url);
  const tbody = $('readings');
  tbody.replaceChildren();
  if (!res.ok) { message('Could not load readings.'); return; }
  for (const r of res.data) {
    const tr = document.createElement('tr');
    for (const v of [r.id, r.measuredAt.replace('T', ' '), r.systolic, r.diastolic, r.pulse, r.note || '']) {
      const td = document.createElement('td');
      td.textContent = String(v); // textContent: no HTML injection
      tr.appendChild(td);
    }
    const td = document.createElement('td');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = 'Delete';
    btn.addEventListener('click', () => deleteReading(r.id));
    td.appendChild(btn);
    tr.appendChild(td);
    tbody.appendChild(tr);
  }
}

async function deleteReading(id) {
  const res = await api('DELETE', '/api/readings/' + encodeURIComponent(id));
  message(res.ok ? 'Reading deleted.' : 'Could not delete reading.');
  await Promise.all([loadReadings(), loadHint()]);
}

function credentials() {
  return { email: $('email').value.trim(), password: $('password').value };
}

document.addEventListener('DOMContentLoaded', () => {
  $('auth-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const res = await api('POST', '/api/login', credentials());
    if (res.ok) {
      $('password').value = '';
      message('');
      await showApp();
    } else {
      message(res.status === 429 ? 'Too many attempts, try later.' : 'Invalid email or password.');
    }
  });

  $('register-btn').addEventListener('click', async () => {
    if (!$('auth-form').reportValidity()) return;
    const res = await api('POST', '/api/register', credentials());
    message(res.ok ? 'Registered. You can now log in.'
      : (res.status === 429 ? 'Too many attempts, try later.'
        : 'Registration failed (password must be 8-128 characters, email must be valid and unused).'));
  });

  $('logout-btn').addEventListener('click', async () => {
    await api('POST', '/api/logout');
    message('Logged out.');
    await showApp();
  });

  $('reading-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = {
      systolic: Number($('systolic').value),
      diastolic: Number($('diastolic').value),
      pulse: Number($('pulse').value),
      measuredAt: $('measuredAt').value,
      note: $('note').value,
    };
    const res = await api('POST', '/api/readings', body);
    if (res.ok) {
      $('reading-form').reset();
      message('Reading added.');
      await Promise.all([loadReadings(), loadHint()]);
    } else {
      message('Could not add reading. Please check the values.');
    }
  });

  $('search-form').addEventListener('submit', (e) => {
    e.preventDefault();
    loadReadings();
  });

  showApp();
});
