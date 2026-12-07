'use strict';

// All user-provided text is inserted with textContent (never innerHTML) to prevent XSS.
let csrf = null;

const $ = (id) => document.getElementById(id);

async function loadCsrf() {
    const res = await fetch('/api/csrf', { credentials: 'same-origin' });
    csrf = await res.json();
}

async function api(method, url, body) {
    const headers = { 'Accept': 'application/json' };
    if (method !== 'GET') {
        if (!csrf) await loadCsrf();
        headers[csrf.headerName] = csrf.token;
    }
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const res = await fetch(url, {
        method, headers, credentials: 'same-origin',
        body: body === undefined ? undefined : JSON.stringify(body)
    });
    let data = null;
    if (res.status !== 204) {
        try { data = await res.json(); } catch (e) { data = null; }
    }
    return { ok: res.ok, status: res.status, data };
}

function showMessage(text) {
    $('message').textContent = text || '';
}

function errorText(r) {
    if (r.data && r.data.fields) {
        return 'Invalid input: ' + Object.entries(r.data.fields).map(([k, v]) => k + ' ' + v).join('; ');
    }
    return (r.data && r.data.error) || ('Request failed (' + r.status + ')');
}

async function showDiary(email) {
    $('auth-section').hidden = true;
    $('diary-section').hidden = false;
    $('user-email').textContent = email;
    await refresh();
}

function showAuth() {
    $('diary-section').hidden = true;
    $('auth-section').hidden = false;
}

async function refresh() {
    const q = $('search').value.trim();
    const r = await api('GET', '/api/readings' + (q ? '?q=' + encodeURIComponent(q) : ''));
    if (r.status === 401) return showAuth();
    if (!r.ok) return showMessage(errorText(r));
    renderReadings(r.data);

    const h = await api('GET', '/api/hint');
    const hintEl = $('hint');
    hintEl.className = 'hint';
    if (h.ok && h.data.hint) {
        hintEl.textContent = 'Your most recent reading is: ' + h.data.hint;
        hintEl.classList.add('hint-' + h.data.hint);
    } else {
        hintEl.textContent = 'No readings yet.';
    }
}

function renderReadings(list) {
    const tbody = $('readings');
    tbody.replaceChildren();
    for (const r of list) {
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
}

async function deleteReading(id) {
    const r = await api('DELETE', '/api/readings/' + encodeURIComponent(id));
    showMessage(r.ok ? 'Reading deleted.' : errorText(r));
    await refresh();
}

async function login() {
    const r = await api('POST', '/api/login', { email: $('email').value, password: $('password').value });
    $('password').value = '';
    await loadCsrf(); // session and CSRF token change after login
    if (!r.ok) return showMessage(errorText(r));
    showMessage('');
    await showDiary(r.data.email);
}

async function register() {
    const r = await api('POST', '/api/register', { email: $('email').value, password: $('password').value });
    if (!r.ok) return showMessage(errorText(r));
    showMessage('Registered. Logging in...');
    await login();
}

document.addEventListener('DOMContentLoaded', async () => {
    $('auth-form').addEventListener('submit', (e) => { e.preventDefault(); login(); });
    $('register-btn').addEventListener('click', () => {
        if ($('auth-form').reportValidity()) register();
    });
    $('logout-btn').addEventListener('click', async () => {
        await api('POST', '/api/logout');
        await loadCsrf();
        showMessage('Logged out.');
        showAuth();
    });
    $('reading-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const note = $('note').value.trim();
        const r = await api('POST', '/api/readings', {
            systolic: Number($('systolic').value),
            diastolic: Number($('diastolic').value),
            pulse: Number($('pulse').value),
            measuredAt: $('measuredAt').value,
            note: note === '' ? null : note
        });
        if (!r.ok) return showMessage(errorText(r));
        showMessage('Reading added.');
        $('reading-form').reset();
        await refresh();
    });
    $('search-form').addEventListener('submit', (e) => { e.preventDefault(); refresh(); });

    await loadCsrf();
    const me = await api('GET', '/api/me');
    if (me.ok) await showDiary(me.data.email); else showAuth();
});
