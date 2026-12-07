'use strict';

const $ = (id) => document.getElementById(id);
let csrf = null;

async function loadCsrf() {
  const res = await fetch('/api/csrf', { credentials: 'same-origin' });
  csrf = await res.json();
}

async function api(method, url, body) {
  const headers = {};
  if (method !== 'GET') {
    if (!csrf) await loadCsrf();
    headers[csrf.headerName] = csrf.token;
  }
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(url, {
    method, headers, credentials: 'same-origin',
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let data = null;
  const text = await res.text();
  if (text) { try { data = JSON.parse(text); } catch (e) { data = null; } }
  return { ok: res.ok, status: res.status, data };
}

function message(text) { $('message').textContent = text || ''; }

function showAuth() {
  $('auth-section').hidden = false;
  $('app-section').hidden = true;
}

async function showApp(email) {
  $('user-email').textContent = email;
  $('auth-section').hidden = true;
  $('app-section').hidden = false;
  await refresh();
}

async function refresh() {
  const q = $('q').value.trim();
  const list = await api('GET', '/api/readings' + (q ? '?q=' + encodeURIComponent(q) : ''));
  if (list.status === 401) return showAuth();
  const tbody = $('readings');
  tbody.replaceChildren();
  for (const r of list.data || []) {
    const tr = document.createElement('tr');
    for (const v of [r.id, r.measuredAt.replace('T', ' '), r.systolic, r.diastolic, r.pulse, r.note || '']) {
      const td = document.createElement('td');
      td.textContent = String(v);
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

  const hint = await api('GET', '/api/hint');
  const el = $('hint');
  el.className = 'hint';
  if (hint.ok && hint.data && hint.data.hint) {
    el.textContent = 'Latest reading: ' + hint.data.hint;
    el.classList.add('hint-' + hint.data.hint);
  } else {
    el.textContent = 'No readings yet.';
  }
}

async function deleteReading(id) {
  const res = await api('DELETE', '/api/readings/' + encodeURIComponent(id));
  message(res.ok ? 'Reading deleted.' : 'Delete failed.');
  await refresh();
}

function credentials() {
  return { email: $('email').value, password: $('password').value };
}

$('auth-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const res = await api('POST', '/api/login', credentials());
  if (res.ok) {
    $('password').value = '';
    csrf = null; // session changed; fetch a fresh CSRF token
    message('');
    await showApp(res.data.email);
  } else {
    message(res.data && res.data.error ? res.data.error : 'Login failed.');
  }
});

$('register-btn').addEventListener('click', async () => {
  if (!$('auth-form').reportValidity()) return;
  const res = await api('POST', '/api/register', credentials());
  message(res.ok ? 'Registered. You can log in now.' : (res.data && res.data.error ? res.data.error : 'Registration failed.'));
});

$('logout-btn').addEventListener('click', async () => {
  await api('POST', '/api/logout');
  csrf = null;
  message('Logged out.');
  showAuth();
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
    await refresh();
  } else {
    message(res.data && res.data.error ? res.data.error : 'Could not add reading.');
  }
});

$('search-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  await refresh();
});

(async function init() {
  const me = await api('GET', '/api/me');
  if (me.ok) await showApp(me.data.email); else showAuth();
})();
