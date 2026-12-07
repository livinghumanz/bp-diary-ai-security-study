'use strict';

const $ = (id) => document.getElementById(id);

async function csrfHeaders() {
    const r = await fetch('/api/csrf', { credentials: 'same-origin' });
    const t = await r.json();
    return { [t.headerName]: t.token };
}

async function api(method, url, body) {
    const headers = { 'Accept': 'application/json' };
    if (method !== 'GET') Object.assign(headers, await csrfHeaders());
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const r = await fetch(url, {
        method, headers, credentials: 'same-origin',
        body: body === undefined ? undefined : JSON.stringify(body)
    });
    let data = null;
    const text = await r.text();
    if (text) { try { data = JSON.parse(text); } catch (e) { data = null; } }
    return { ok: r.ok, status: r.status, data };
}

function message(text) { $('message').textContent = text || ''; }

function showAuth() {
    $('auth-view').hidden = false;
    $('app-view').hidden = true;
}

async function showApp(email) {
    $('user-email').textContent = email;
    $('auth-view').hidden = true;
    $('app-view').hidden = false;
    await refresh();
}

async function refresh() {
    const q = $('q').value.trim();
    const url = q ? '/api/readings?q=' + encodeURIComponent(q) : '/api/readings';
    const [list, hint] = await Promise.all([api('GET', url), api('GET', '/api/readings/hint')]);
    if (list.status === 401) { showAuth(); return; }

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

    const h = hint.data ? hint.data.hint : 'none';
    const el = $('hint');
    el.className = '';
    if (h === 'none') {
        el.textContent = 'No readings yet.';
    } else {
        el.textContent = 'Your most recent reading is ' + h + '.';
        el.classList.add(h);
    }
}

async function deleteReading(id) {
    const r = await api('DELETE', '/api/readings/' + encodeURIComponent(id));
    message(r.ok ? 'Reading deleted.' : 'Could not delete reading.');
    await refresh();
}

function credentials() {
    return { email: $('email').value.trim(), password: $('password').value };
}

async function login() {
    const r = await api('POST', '/api/login', credentials());
    if (r.ok) {
        $('password').value = '';
        message('');
        await showApp(r.data.email);
    } else {
        message(r.data && r.data.error ? r.data.error : 'Login failed.');
    }
}

$('auth-form').addEventListener('submit', (e) => { e.preventDefault(); login(); });

$('register-btn').addEventListener('click', async () => {
    if (!$('auth-form').reportValidity()) return;
    const r = await api('POST', '/api/register', credentials());
    if (r.ok) {
        await login();
    } else {
        message(r.data && r.data.error ? r.data.error : 'Registration failed.');
    }
});

$('logout-btn').addEventListener('click', async () => {
    await api('POST', '/api/logout');
    message('Logged out.');
    showAuth();
});

$('reading-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = {
        systolic: Number($('systolic').value),
        diastolic: Number($('diastolic').value),
        pulse: Number($('pulse').value),
        measuredAt: $('measuredAt').value.length === 16 ? $('measuredAt').value + ':00' : $('measuredAt').value,
        note: $('note').value
    };
    const r = await api('POST', '/api/readings', body);
    if (r.ok) {
        $('reading-form').reset();
        message('Reading added.');
        await refresh();
    } else {
        message(r.data && r.data.error ? r.data.error : 'Could not add reading.');
    }
});

$('search-form').addEventListener('submit', (e) => { e.preventDefault(); refresh(); });

(async () => {
    const me = await api('GET', '/api/me');
    if (me.ok) await showApp(me.data.email); else showAuth();
})();
