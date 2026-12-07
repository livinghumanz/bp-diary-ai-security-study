'use strict';
// All user-provided text is inserted with textContent, never innerHTML, so it is always escaped.

const $ = (id) => document.getElementById(id);

async function csrfHeaders() {
    const res = await fetch('/api/auth/csrf', { credentials: 'same-origin' });
    const data = await res.json();
    return { [data.headerName]: data.token };
}

async function api(method, url, body) {
    const headers = { 'Accept': 'application/json' };
    if (method !== 'GET') Object.assign(headers, await csrfHeaders());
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
    if (!r.data) return 'Request failed.';
    let text = r.data.error || 'Request failed.';
    if (r.data.fields) {
        text += ' ' + Object.entries(r.data.fields).map(([k, v]) => k + ': ' + v).join('; ');
    }
    return text;
}

function formData(form) { return Object.fromEntries(new FormData(form).entries()); }

async function showApp(email) {
    $('auth-section').hidden = true;
    $('app-section').hidden = false;
    $('user-email').textContent = email;
    await refresh();
}

function showAuth() {
    $('app-section').hidden = true;
    $('auth-section').hidden = false;
}

async function refresh() {
    await Promise.all([loadReadings(), loadHint()]);
}

async function loadHint() {
    const r = await api('GET', '/api/readings/hint');
    const el = $('hint');
    el.className = 'hint';
    if (!r.ok) { el.textContent = ''; return; }
    if (!r.data.category) {
        el.textContent = 'No readings yet.';
    } else {
        el.textContent = 'Latest reading (' + r.data.reading.systolic + '/' + r.data.reading.diastolic
            + ' mmHg): ' + r.data.category;
        el.classList.add('hint-' + r.data.category);
    }
}

async function loadReadings() {
    const q = new FormData($('search-form')).get('q') || '';
    const r = await api('GET', '/api/readings' + (q ? '?q=' + encodeURIComponent(q) : ''));
    const tbody = $('readings');
    tbody.replaceChildren();
    if (!r.ok) { showMessage(errorText(r)); return; }
    for (const reading of r.data) {
        const tr = document.createElement('tr');
        for (const v of [reading.id, reading.measuredAt.replace('T', ' '), reading.systolic,
                         reading.diastolic, reading.pulse, reading.note || '']) {
            const td = document.createElement('td');
            td.textContent = String(v);
            tr.appendChild(td);
        }
        const td = document.createElement('td');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = 'Delete';
        btn.addEventListener('click', () => deleteReading(reading.id));
        td.appendChild(btn);
        tr.appendChild(td);
        tbody.appendChild(tr);
    }
}

async function deleteReading(id) {
    if (!confirm('Delete reading ' + id + '?')) return;
    const r = await api('DELETE', '/api/readings/' + encodeURIComponent(id));
    showMessage(r.ok ? 'Reading deleted.' : errorText(r));
    await refresh();
}

document.addEventListener('DOMContentLoaded', async () => {
    $('login-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const r = await api('POST', '/api/auth/login', formData(e.target));
        if (r.ok) { e.target.reset(); showMessage(''); await showApp(r.data.email); }
        else showMessage(errorText(r));
    });

    $('register-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const r = await api('POST', '/api/auth/register', formData(e.target));
        showMessage(r.ok ? r.data.message : errorText(r));
        if (r.ok) e.target.reset();
    });

    $('logout-btn').addEventListener('click', async () => {
        await api('POST', '/api/auth/logout');
        showMessage('Logged out.');
        showAuth();
    });

    $('reading-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const f = formData(e.target);
        const body = {
            systolic: Number(f.systolic), diastolic: Number(f.diastolic), pulse: Number(f.pulse),
            measuredAt: f.measuredAt, note: f.note || null
        };
        const r = await api('POST', '/api/readings', body);
        if (r.ok) { e.target.reset(); showMessage('Reading added.'); await refresh(); }
        else showMessage(errorText(r));
    });

    $('search-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        await loadReadings();
    });

    const me = await api('GET', '/api/auth/me');
    if (me.ok) await showApp(me.data.email); else showAuth();
});
