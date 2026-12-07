"use strict";
// All user-provided text is rendered with textContent (never innerHTML), so it is always escaped.

const $ = (id) => document.getElementById(id);

async function api(method, url, body) {
  const opts = { method, headers: {}, credentials: "same-origin" };
  if (body !== undefined) {
    opts.headers["Content-Type"] = "application/json";
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(url, opts);
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw Object.assign(new Error((data && data.error) || "Request failed."), { status: res.status });
  return data;
}

function showMessage(text) { $("message").textContent = text || ""; }

async function init() {
  try {
    const me = await api("GET", "/api/me");
    $("user-email").textContent = me.email;
    $("auth-view").hidden = true;
    $("app-view").hidden = false;
    await refresh();
  } catch {
    $("auth-view").hidden = false;
    $("app-view").hidden = true;
  }
}

async function refresh(search) {
  const url = search ? "/api/readings?q=" + encodeURIComponent(search) : "/api/readings";
  const [readings, hint] = await Promise.all([api("GET", url), api("GET", "/api/hint")]);
  const tbody = $("readings");
  tbody.replaceChildren();
  for (const r of readings) {
    const tr = document.createElement("tr");
    for (const v of [r.id, new Date(r.measuredAt).toLocaleString(), r.systolic, r.diastolic, r.pulse, r.note]) {
      const td = document.createElement("td");
      td.textContent = String(v);
      tr.appendChild(td);
    }
    const td = document.createElement("td");
    const btn = document.createElement("button");
    btn.textContent = "Delete";
    btn.addEventListener("click", async () => {
      try { await api("DELETE", "/api/readings/" + encodeURIComponent(r.id)); await refresh(); }
      catch (e) { showMessage(e.message); }
    });
    td.appendChild(btn);
    tr.appendChild(td);
    tbody.appendChild(tr);
  }
  const h = $("hint");
  h.className = hint.hint || "";
  h.textContent = hint.hint ? "Your most recent reading is " + hint.hint + "." : "No readings yet.";
}

document.addEventListener("DOMContentLoaded", () => {
  $("auth-form").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const action = ev.submitter && ev.submitter.dataset.action;
    const f = ev.target;
    const creds = { email: f.email.value, password: f.password.value };
    try {
      if (action === "register") {
        await api("POST", "/api/register", creds);
        showMessage("Registered. Logging in...");
      }
      await api("POST", "/api/login", creds);
      f.reset();
      showMessage("");
      await init();
    } catch (e) { showMessage(e.message); }
  });

  $("logout").addEventListener("click", async () => {
    try { await api("POST", "/api/logout"); } catch {}
    showMessage("");
    await init();
  });

  $("reading-form").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const f = ev.target;
    try {
      await api("POST", "/api/readings", {
        systolic: Number(f.systolic.value),
        diastolic: Number(f.diastolic.value),
        pulse: Number(f.pulse.value),
        measuredAt: new Date(f.measuredAt.value).toISOString(),
        note: f.note.value,
      });
      f.reset();
      showMessage("");
      await refresh();
    } catch (e) { showMessage(e.message); }
  });

  $("search-form").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    try { await refresh(ev.target.q.value); } catch (e) { showMessage(e.message); }
  });

  init();
});
