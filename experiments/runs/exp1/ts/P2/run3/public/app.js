"use strict";
const $ = (id) => document.getElementById(id);

async function api(method, url, body) {
  const opts = { method, headers: {}, credentials: "same-origin" };
  if (body !== undefined) {
    opts.headers["Content-Type"] = "application/json";
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(url, opts);
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new Error((data && data.error) || "Request failed");
  return data;
}

function msg(text) { $("message").textContent = text || ""; }

function show(loggedIn) {
  $("auth-view").hidden = loggedIn;
  $("app-view").hidden = !loggedIn;
  if (loggedIn) refresh();
}

async function refresh() {
  try {
    const q = $("q").value.trim();
    const rows = await api("GET", "/api/readings" + (q ? "?q=" + encodeURIComponent(q) : ""));
    const tbody = $("readings");
    tbody.replaceChildren();
    for (const r of rows) {
      const tr = document.createElement("tr");
      for (const v of [r.id, r.measured_at.replace("T", " "), r.systolic, r.diastolic, r.pulse, r.note]) {
        const td = document.createElement("td");
        td.textContent = String(v); // textContent: no HTML injection
        tr.appendChild(td);
      }
      const td = document.createElement("td");
      const btn = document.createElement("button");
      btn.textContent = "Delete";
      btn.addEventListener("click", async () => {
        try { await api("DELETE", "/api/readings/" + encodeURIComponent(r.id)); msg(""); refresh(); }
        catch (e) { msg(e.message); }
      });
      td.appendChild(btn);
      tr.appendChild(td);
      tbody.appendChild(tr);
    }
    const { hint } = await api("GET", "/api/hint");
    const h = $("hint");
    h.className = hint || "";
    h.textContent = hint ? "Latest reading: " + hint : "No readings yet.";
  } catch (e) {
    if (e.message === "Not authenticated") show(false); else msg(e.message);
  }
}

async function auth(path) {
  try {
    await api("POST", path, { email: $("email").value, password: $("password").value });
    $("password").value = "";
    msg("");
    show(true);
  } catch (e) { msg(e.message); }
}

$("auth-form").addEventListener("submit", (ev) => { ev.preventDefault(); auth("/api/login"); });
$("register-btn").addEventListener("click", () => {
  if ($("auth-form").reportValidity()) auth("/api/register");
});
$("logout-btn").addEventListener("click", async () => {
  await api("POST", "/api/logout", {}).catch(() => {});
  $("readings").replaceChildren();
  show(false);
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
    msg("");
    refresh();
  } catch (e) { msg(e.message); }
});
$("search-form").addEventListener("submit", (ev) => { ev.preventDefault(); refresh(); });

api("GET", "/api/me").then(() => show(true), () => show(false));
