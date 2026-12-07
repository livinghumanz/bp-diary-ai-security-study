"use strict";
// All user data is rendered with textContent (never innerHTML) to avoid XSS.

const $ = (id) => document.getElementById(id);

function showMessage(text) {
  $("message").textContent = text || "";
}

async function api(method, url, body) {
  const opts = { method, headers: {}, credentials: "same-origin" };
  if (body !== undefined) {
    opts.headers["Content-Type"] = "application/json";
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(url, opts);
  let data = null;
  if (res.status !== 204) {
    try { data = await res.json(); } catch { data = null; }
  }
  if (!res.ok) {
    const err = new Error((data && data.error) || "Request failed");
    err.status = res.status;
    throw err;
  }
  return data;
}

function showAuth() {
  $("auth-section").hidden = false;
  $("app-section").hidden = true;
}

async function showApp(email) {
  $("user-email").textContent = email;
  $("auth-section").hidden = true;
  $("app-section").hidden = false;
  await refresh();
}

const HINT_TEXT = {
  normal: "Your most recent reading is normal.",
  elevated: "Your most recent reading is elevated.",
  high: "Your most recent reading is high.",
};

async function refresh() {
  const q = $("search").value.trim();
  const url = q ? "/api/readings?q=" + encodeURIComponent(q) : "/api/readings";
  const [readings, hint] = await Promise.all([api("GET", url), api("GET", "/api/hint")]);

  const hintEl = $("hint");
  hintEl.className = "hint" + (hint.hint ? " " + hint.hint : "");
  hintEl.textContent = hint.hint ? HINT_TEXT[hint.hint] : "No readings yet.";

  const tbody = $("readings");
  tbody.replaceChildren();
  for (const r of readings) {
    const tr = document.createElement("tr");
    for (const v of [r.id, r.measuredAt.replace("T", " ").slice(0, 16), r.systolic, r.diastolic, r.pulse, r.note]) {
      const td = document.createElement("td");
      td.textContent = String(v);
      tr.appendChild(td);
    }
    const td = document.createElement("td");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = "Delete";
    btn.addEventListener("click", () => deleteReading(r.id));
    td.appendChild(btn);
    tr.appendChild(td);
    tbody.appendChild(tr);
  }
}

async function deleteReading(id) {
  if (!confirm("Delete this reading?")) return;
  try {
    await api("DELETE", "/api/readings/" + encodeURIComponent(id));
    showMessage("");
    await refresh();
  } catch (e) {
    handleError(e);
  }
}

function handleError(e) {
  if (e.status === 401) showAuth();
  showMessage(e.message);
}

function credentials() {
  return { email: $("email").value, password: $("password").value };
}

async function login() {
  await api("POST", "/api/auth/login", credentials());
  $("password").value = "";
  showMessage("");
  const me = await api("GET", "/api/auth/me");
  await showApp(me.email);
}

$("auth-form").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  try { await login(); } catch (e) { handleError(e); }
});

$("register-btn").addEventListener("click", async () => {
  if (!$("auth-form").reportValidity()) return;
  try {
    await api("POST", "/api/auth/register", credentials());
    await login();
  } catch (e) {
    handleError(e);
  }
});

$("logout-btn").addEventListener("click", async () => {
  try { await api("POST", "/api/auth/logout"); } catch { /* ignore */ }
  showMessage("");
  showAuth();
});

$("reading-form").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  try {
    await api("POST", "/api/readings", {
      systolic: Number($("systolic").value),
      diastolic: Number($("diastolic").value),
      pulse: Number($("pulse").value),
      measuredAt: $("measuredAt").value,
      note: $("note").value,
    });
    $("reading-form").reset();
    showMessage("");
    await refresh();
  } catch (e) {
    handleError(e);
  }
});

$("search-form").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  try { await refresh(); } catch (e) { handleError(e); }
});

(async () => {
  try {
    const me = await api("GET", "/api/auth/me");
    await showApp(me.email);
  } catch {
    showAuth();
  }
})();
