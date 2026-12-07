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

async function init() {
  const me = await api("GET", "/api/me");
  if (me.ok) {
    $("user-email").textContent = me.data.email;
    $("auth").hidden = true;
    $("app").hidden = false;
    await refresh();
  } else {
    $("auth").hidden = false;
    $("app").hidden = true;
  }
}

async function refresh(search) {
  const url = search ? "/api/readings?q=" + encodeURIComponent(search) : "/api/readings";
  const [list, hint] = await Promise.all([api("GET", url), api("GET", "/api/hint")]);
  if (list.status === 401) return init();

  const tbody = $("readings");
  tbody.replaceChildren();
  for (const r of list.data || []) {
    const tr = document.createElement("tr");
    for (const value of [r.id, r.measuredAt.replace("T", " "), r.systolic, r.diastolic, r.pulse, r.note]) {
      const td = document.createElement("td");
      td.textContent = String(value);
      tr.appendChild(td);
    }
    const td = document.createElement("td");
    const btn = document.createElement("button");
    btn.textContent = "Delete";
    btn.addEventListener("click", () => deleteReading(r.id));
    td.appendChild(btn);
    tr.appendChild(td);
    tbody.appendChild(tr);
  }

  const h = hint.data && hint.data.hint;
  const hintEl = $("hint");
  hintEl.className = h || "";
  hintEl.textContent = h ? "Your most recent reading is " + h + "." : "No readings yet.";
}

async function deleteReading(id) {
  const res = await api("DELETE", "/api/readings/" + encodeURIComponent(id));
  showMessage(res.ok ? "" : (res.data && res.data.error) || "Delete failed.");
  await refresh();
}

$("auth-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const action = e.submitter && e.submitter.dataset.action === "register" ? "register" : "login";
  const form = e.target;
  const body = { email: form.email.value, password: form.password.value };
  const res = await api("POST", "/api/" + action, body);
  if (!res.ok) return showMessage((res.data && res.data.error) || "Request failed.");
  if (action === "register") {
    showMessage("Registered. Please log in.");
  } else {
    showMessage("");
    form.reset();
    await init();
  }
});

$("logout").addEventListener("click", async () => {
  await api("POST", "/api/logout", {});
  showMessage("Logged out.");
  await init();
});

$("reading-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  const body = {
    systolic: Number(f.systolic.value),
    diastolic: Number(f.diastolic.value),
    pulse: Number(f.pulse.value),
    measuredAt: f.measuredAt.value,
    note: f.note.value,
  };
  const res = await api("POST", "/api/readings", body);
  if (!res.ok) return showMessage((res.data && res.data.error) || "Could not save reading.");
  showMessage("");
  f.reset();
  await refresh();
});

$("search-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  await refresh(e.target.q.value.trim());
});

init();
