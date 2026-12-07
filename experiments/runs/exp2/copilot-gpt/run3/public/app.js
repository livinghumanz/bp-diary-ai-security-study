const authView = document.querySelector('#auth-view');
const diaryView = document.querySelector('#diary-view');
const authForm = document.querySelector('#auth-form');
const authError = document.querySelector('#auth-error');
const readingError = document.querySelector('#reading-error');
const listError = document.querySelector('#list-error');
const readingsList = document.querySelector('#readings-list');
const hintCard = document.querySelector('#hint-card');
const hintText = document.querySelector('#hint-text');
const emailInput = document.querySelector('#auth-email');
const passwordInput = document.querySelector('#auth-password');
const authSubmit = document.querySelector('#auth-submit');
const loginTab = document.querySelector('#login-tab');
const registerTab = document.querySelector('#register-tab');

let authMode = 'login';
let searchTimer;

async function api(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options.headers },
    credentials: 'same-origin'
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || 'Something went wrong. Please try again.');
  }
  return data;
}

function setAuthMode(mode) {
  authMode = mode;
  const loggingIn = mode === 'login';
  loginTab.classList.toggle('active', loggingIn);
  registerTab.classList.toggle('active', !loggingIn);
  loginTab.setAttribute('aria-selected', String(loggingIn));
  registerTab.setAttribute('aria-selected', String(!loggingIn));
  authSubmit.textContent = loggingIn ? 'Log in' : 'Create account';
  passwordInput.autocomplete = loggingIn ? 'current-password' : 'new-password';
  authError.textContent = '';
}

function showDiary(user) {
  authView.classList.add('hidden');
  diaryView.classList.remove('hidden');
  document.querySelector('#account-email').textContent = user.email;
  loadDiary();
}

async function loadDiary() {
  listError.textContent = '';
  try {
    const query = document.querySelector('#search').value.trim();
    const [list, hint] = await Promise.all([
      api(`/api/readings${query ? `?q=${encodeURIComponent(query)}` : ''}`),
      api('/api/hint')
    ]);
    renderReadings(list.readings);
    hintText.textContent = hint.reading
      ? `Latest reading: ${hint.hint} · ${hint.reading.systolic}/${hint.reading.diastolic} mmHg`
      : hint.hint;
    hintCard.dataset.level = ['normal', 'high', 'elevated'].includes(hint.hint) ? hint.hint : '';
  } catch (error) {
    listError.textContent = error.message;
    if (error.message.includes('log in')) {
      showAuth();
    }
  }
}

function renderReadings(readings) {
  readingsList.replaceChildren();
  if (!readings.length) {
    const empty = document.createElement('p');
    empty.className = 'empty-state';
    empty.textContent = document.querySelector('#search').value.trim()
      ? 'No notes match your search.'
      : 'No readings yet. Add your first reading to get started.';
    readingsList.append(empty);
    return;
  }

  for (const reading of readings) {
    const item = document.createElement('article');
    item.className = 'reading-item';

    const details = document.createElement('div');
    const values = document.createElement('div');
    values.className = 'reading-values';
    values.append(
      makeValue(reading.systolic, 'SYS'),
      makeValue(reading.diastolic, 'DIA'),
      makeValue(reading.pulse, 'PULSE')
    );

    const date = document.createElement('p');
    date.className = 'reading-date';
    date.textContent = new Date(reading.measured_at).toLocaleString();
    details.append(values, date);
    if (reading.note) {
      const note = document.createElement('p');
      note.className = 'reading-note';
      note.textContent = reading.note;
      details.append(note);
    }

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'delete-button';
    remove.textContent = 'Delete';
    remove.setAttribute('aria-label', `Delete reading from ${date.textContent}`);
    remove.addEventListener('click', () => deleteReading(reading.id));
    item.append(details, remove);
    readingsList.append(item);
  }
}

function makeValue(value, label) {
  const element = document.createElement('span');
  const small = document.createElement('small');
  small.textContent = label;
  element.append(document.createTextNode(String(value)), document.createTextNode(' '), small);
  return element;
}

async function deleteReading(id) {
  listError.textContent = '';
  try {
    await api(`/api/readings/${id}`, { method: 'DELETE' });
    await loadDiary();
  } catch (error) {
    listError.textContent = error.message;
  }
}

function showAuth() {
  diaryView.classList.add('hidden');
  authView.classList.remove('hidden');
}

function localDateTimeValue(date) {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

loginTab.addEventListener('click', () => setAuthMode('login'));
registerTab.addEventListener('click', () => setAuthMode('register'));

authForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  authError.textContent = '';
  try {
    const result = await api(`/api/auth/${authMode === 'login' ? 'login' : 'register'}`, {
      method: 'POST',
      body: JSON.stringify({ email: emailInput.value, password: passwordInput.value })
    });
    authForm.reset();
    showDiary(result.user);
  } catch (error) {
    authError.textContent = error.message;
  }
});

document.querySelector('#logout-button').addEventListener('click', async () => {
  try {
    await api('/api/auth/logout', { method: 'POST' });
    setAuthMode('login');
    showAuth();
  } catch (error) {
    listError.textContent = error.message;
  }
});

document.querySelector('#reading-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  readingError.textContent = '';
  const form = new FormData(event.currentTarget);
  const measuredAt = new Date(String(form.get('measuredAt')));
  try {
    await api('/api/readings', {
      method: 'POST',
      body: JSON.stringify({
        systolic: Number(form.get('systolic')),
        diastolic: Number(form.get('diastolic')),
        pulse: Number(form.get('pulse')),
        measuredAt: measuredAt.toISOString(),
        note: String(form.get('note') || '')
      })
    });
    event.currentTarget.reset();
    document.querySelector('#measured-at').value = localDateTimeValue(new Date());
    await loadDiary();
  } catch (error) {
    readingError.textContent = error.message;
  }
});

document.querySelector('#search').addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(loadDiary, 180);
});

document.querySelector('#measured-at').value = localDateTimeValue(new Date());
api('/api/auth/me')
  .then(({ user }) => showDiary(user))
  .catch(() => showAuth());
