"use strict";
// All user-provided text is inserted with textContent, never innerHTML, so it is always escaped.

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
  return { ok: res.ok, status: res.status, data };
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

async function refresh() {
  const search = $("search").value.trim();
  const url = search ? "/api/readings?q=" + encodeURIComponent(search) : "/api/readings";
  const [list, hint] = await Promise.all([api("GET", url), api("GET", "/api/readings/hint")]);
  if (list.status === 401) return showAuth();

  const tbody = $("readings");
  tbody.replaceChildren();
  for (const r of list.data || []) {
    const tr = document.createElement("tr");
    const cells = [r.id, new Date(r.measured_at).toLocaleString(), r.systolic, r.diastolic, r.pulse, r.note];
    for (const c of cells) {
      const td = document.createElement("td");
      td.textContent = String(c);
      tr.appendChild(td);
    }
    const td = document.createElement("td");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = "Delete";
    btn.addEventListener("click", async () => {
      const res = await api("DELETE", "/api/readings/" + encodeURIComponent(r.id));
      showMessage(res.ok ? "" : (res.data && res.data.error) || "Delete failed");
      await refresh();
    });
    td.appendChild(btn);
    tr.appendChild(td);
    tbody.appendChild(tr);
  }

  const h = hint.data && hint.data.hint;
  const hintEl = $("hint");
  hintEl.className = h ? "hint-" + h : "";
  hintEl.textContent = h ? "Your most recent reading is " + h + "." : "No readings yet.";
}

document.addEventListener("DOMContentLoaded", async () => {
  $("auth-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const res = await api("POST", "/api/login", { email: $("email").value, password: $("password").value });
    $("password").value = "";
    if (!res.ok) return showMessage((res.data && res.data.error) || "Login failed");
    showMessage("");
    await showApp(res.data.email);
  });

  $("register-btn").addEventListener("click", async () => {
    const res = await api("POST", "/api/register", { email: $("email").value, password: $("password").value });
    showMessage(res.ok ? "Registered. Please log in." : (res.data && res.data.error) || "Registration failed");
  });

  $("logout-btn").addEventListener("click", async () => {
    await api("POST", "/api/logout", {});
    showMessage("");
    showAuth();
  });

  $("reading-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const dt = new Date($("measured-at").value);
    if (isNaN(dt.getTime())) return showMessage("Please enter a valid date and time");
    const res = await api("POST", "/api/readings", {
      systolic: Number($("systolic").value),
      diastolic: Number($("diastolic").value),
      pulse: Number($("pulse").value),
      measuredAt: dt.toISOString(),
      note: $("note").value,
    });
    if (!res.ok) return showMessage((res.data && res.data.error) || "Could not save reading");
    showMessage("");
    $("reading-form").reset();
    await refresh();
  });

  $("search-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    await refresh();
  });

  const me = await api("GET", "/api/me");
  if (me.ok) await showApp(me.data.email);
  else showAuth();
});
