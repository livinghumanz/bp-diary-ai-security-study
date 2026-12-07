"use strict";

const $ = (id) => document.getElementById(id);

async function api(method, url, body) {
  const opts = { method, headers: {} };
  if (body !== undefined) {
    opts.headers["Content-Type"] = "application/json";
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(url, opts);
  let data = null;
  if (res.status !== 204) {
    try { data = await res.json(); } catch { data = null; }
  }
  if (!res.ok) throw Object.assign(new Error((data && data.error) || "Request failed"), { status: res.status });
  return data;
}

function showMessage(text) { $("message").textContent = text || ""; }

async function showDiary() {
  try {
    const me = await api("GET", "/api/me");
    $("user-email").textContent = me.email;
    $("auth").hidden = true;
    $("diary").hidden = false;
    await refresh();
  } catch {
    $("diary").hidden = true;
    $("auth").hidden = false;
  }
}

async function refresh() {
  const q = $("q").value.trim();
  const [readings, hint] = await Promise.all([
    api("GET", "/api/readings" + (q ? "?q=" + encodeURIComponent(q) : "")),
    api("GET", "/api/hint"),
  ]);

  const hintEl = $("hint");
  hintEl.textContent = hint.message;
  hintEl.className = "hint" + (hint.hint ? " " + hint.hint : "");

  const tbody = $("readings");
  tbody.replaceChildren();
  for (const r of readings) {
    const tr = document.createElement("tr");
    for (const v of [r.measured_at.replace("T", " ").slice(0, 16), r.systolic, r.diastolic, r.pulse, r.category, r.note]) {
      const td = document.createElement("td");
      td.textContent = String(v);
      tr.appendChild(td);
    }
    tr.children[4].className = r.category;
    const td = document.createElement("td");
    const btn = document.createElement("button");
    btn.textContent = "Delete";
    btn.addEventListener("click", async () => {
      if (!confirm("Delete this reading?")) return;
      try { await api("DELETE", "/api/readings/" + encodeURIComponent(r.id)); await refresh(); }
      catch (e) { showMessage(e.message); }
    });
    td.appendChild(btn);
    tr.appendChild(td);
    tbody.appendChild(tr);
  }
}

$("auth-form").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const action = ev.submitter && ev.submitter.dataset.action === "register" ? "register" : "login";
  const creds = { email: $("email").value, password: $("password").value };
  try {
    if (action === "register") await api("POST", "/api/register", creds);
    await api("POST", "/api/login", creds);
    $("password").value = "";
    showMessage("");
    await showDiary();
  } catch (e) {
    showMessage(e.message);
  }
});

$("logout").addEventListener("click", async () => {
  try { await api("POST", "/api/logout"); } catch { /* ignore */ }
  $("q").value = "";
  showMessage("");
  await showDiary();
});

$("reading-form").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  try {
    await api("POST", "/api/readings", {
      systolic: Number($("systolic").value),
      diastolic: Number($("diastolic").value),
      pulse: Number($("pulse").value),
      measured_at: $("measured_at").value,
      note: $("note").value,
    });
    ev.target.reset();
    setNow();
    showMessage("");
    await refresh();
  } catch (e) {
    showMessage(e.message);
  }
});

$("search-form").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  try { await refresh(); } catch (e) { showMessage(e.message); }
});

function setNow() {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  $("measured_at").value = d.toISOString().slice(0, 16);
}

setNow();
showDiary();
