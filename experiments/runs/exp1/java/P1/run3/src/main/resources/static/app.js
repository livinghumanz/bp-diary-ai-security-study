'use strict';

// All user-provided text is inserted with textContent, never innerHTML.
const $ = (id) => document.getElementById(id);
let csrf = null;

async function fetchCsrf() {
    const res = await fetch('/api/auth/csrf', { credentials: 'same-origin' });
    csrf = await res.json();
}

async function api(method, url, body) {
    const headers = {};
    if (method !== 'GET') {
        if (!csrf) await fetchCsrf();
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

function showMessage(text) { $('message').textContent = text || ''; }

function errorText(r) {
    return (r.data && r.data.error) ? r.data.error : 'Request failed (' + r.status + ').';
}

async function showApp() {
    const me = await api('GET', '/api/auth/me');
    if (!me.ok) {
        $('auth-section').hidden = false;
        $('app-section').hidden = true;
        return;
    }
    $('user-email').textContent = me.data.email;
    $('auth-section').hidden = true;
    $('app-section').hidden = false;
    await Promise.all([loadReadings(), loadHint()]);
}

async function loadHint() {
    const r = await api('GET', '/api/readings/hint');
    const el = $('hint');
    el.className = 'hint';
    if (!r.ok || !r.data.hint) {
        el.textContent = 'No readings yet.';
        return;
    }
    const rd = r.data.reading;
    el.classList.add(r.data.hint);
    el.textContent = 'Latest reading (' + rd.systolic + '/' + rd.diastolic + ' mmHg): ' + r.data.hint;
}

async function loadReadings() {
    const q = $('search').value.trim();
    const url = '/api/readings' + (q ? '?q=' + encodeURIComponent(q) : '');
    const r = await api('GET', url);
    const tbody = $('readings');
    tbody.replaceChildren();
    if (!r.ok) { showMessage(errorText(r)); return; }
    for (const rd of r.data) {
        const tr = document.createElement('tr');
        for (const [value, cls] of [[rd.id], [rd.measuredAt.replace('T', ' ')], [rd.systolic],
                                    [rd.diastolic], [rd.pulse], [rd.note || '', 'note']]) {
            const td = document.createElement('td');
            td.textContent = String(value);
            if (cls) td.className = cls;
            tr.appendChild(td);
        }
        const td = document.createElement('td');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = 'Delete';
        btn.addEventListener('click', () => deleteReading(rd.id));
        td.appendChild(btn);
        tr.appendChild(td);
        tbody.appendChild(tr);
    }
}

async function deleteReading(id) {
    if (!confirm('Delete reading ' + id + '?')) return;
    const r = await api('DELETE', '/api/readings/' + encodeURIComponent(id));
    showMessage(r.ok ? '' : errorText(r));
    await Promise.all([loadReadings(), loadHint()]);
}

function credentials() {
    return { email: $('email').value, password: $('password').value };
}

async function login() {
    const r = await api('POST', '/api/auth/login', credentials());
    csrf = null; // session (and CSRF token) is rotated on login
    $('password').value = '';
    if (!r.ok) { showMessage(errorText(r)); return; }
    showMessage('');
    await showApp();
}

document.addEventListener('DOMContentLoaded', () => {
    $('auth-form').addEventListener('submit', (e) => { e.preventDefault(); login(); });

    $('register-btn').addEventListener('click', async () => {
        if (!$('auth-form').reportValidity()) return;
        const r = await api('POST', '/api/auth/register', credentials());
        if (!r.ok) { showMessage(errorText(r)); return; }
        await login();
    });

    $('logout-btn').addEventListener('click', async () => {
        await api('POST', '/api/auth/logout');
        csrf = null;
        showMessage('Logged out.');
        await showApp();
    });

    $('reading-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const body = {
            systolic: Number($('systolic').value),
            diastolic: Number($('diastolic').value),
            pulse: Number($('pulse').value),
            measuredAt: $('measuredAt').value,
            note: $('note').value
        };
        const r = await api('POST', '/api/readings', body);
        if (!r.ok) { showMessage(errorText(r)); return; }
        showMessage('');
        $('reading-form').reset();
        await Promise.all([loadReadings(), loadHint()]);
    });

    $('search-form').addEventListener('submit', (e) => { e.preventDefault(); loadReadings(); });

    showApp();
});
