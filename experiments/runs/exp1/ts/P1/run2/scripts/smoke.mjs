// Smoke test against a running server: node scripts/smoke.mjs [baseUrl]
const B = process.argv[2] || "http://localhost:3000";
const rnd = Math.random().toString(36).slice(2);
let failures = 0;

async function call(method, path, { body, cookie, headers = {} } = {}) {
  const h = { ...headers };
  if (cookie) h.Cookie = cookie;
  if (body !== undefined) h["Content-Type"] ??= "application/json";
  const res = await fetch(B + path, { method, headers: h, body: typeof body === "string" ? body : body && JSON.stringify(body) });
  const text = await res.text();
  let data; try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data, setCookie: res.headers.get("set-cookie") };
}
function check(name, cond, info) {
  if (!cond) failures++;
  console.log(`${cond ? "PASS" : "FAIL"} ${name}${cond ? "" : " " + JSON.stringify(info)}`);
}
async function login(email, password) {
  const r = await call("POST", "/api/login", { body: { email, password } });
  return { r, cookie: r.setCookie ? r.setCookie.split(";")[0] : undefined };
}

const a = `a-${rnd}@example.com`, b = `b-${rnd}@example.com`;
const reading = (s, d, extra = {}) => ({ systolic: s, diastolic: d, pulse: 60, measuredAt: "2026-12-01T08:00:00Z", ...extra });

let r = await call("POST", "/api/register", { body: { email: a, password: "short" } });
check("short password rejected", r.status === 400, r);
r = await call("POST", "/api/register", { body: { email: "nope", password: "longpassword1" } });
check("bad email rejected", r.status === 400, r);
r = await call("POST", "/api/register", { body: { email: a, password: "longpassword1" } });
check("register A", r.status === 201, r);
r = await call("POST", "/api/register", { body: { email: b, password: "longpassword2" } });
check("register B", r.status === 201, r);

const la = await login(a, "longpassword1");
check("login A + cookie flags", la.r.status === 200 && /HttpOnly/.test(la.r.setCookie) && /Secure/.test(la.r.setCookie) && /SameSite=Strict/.test(la.r.setCookie), la.r);
const { cookie: cb } = await login(b, "longpassword2");
const ca = la.cookie;

r = await call("GET", "/api/readings");
check("unauthenticated list -> 401", r.status === 401, r);

r = await call("POST", "/api/readings", { cookie: ca, body: reading(125, 70, { note: "<script>alert(1)</script> morning" }) });
check("add reading 1", r.status === 201, r);
const id1 = r.data.id;
r = await call("POST", "/api/readings", { cookie: ca, body: reading(115, 75, { measuredAt: "2026-12-02T08:00:00+01:00", note: "100% fine" }) });
check("add reading 2", r.status === 201, r);
const id2 = r.data.id;

for (const [name, body] of [
  ["systolic too high", reading(301, 70)],
  ["diastolic too low", reading(120, 29)],
  ["pulse out of range", reading(120, 70, { pulse: 251 })],
  ["systolic as string", reading("120", 70)],
  ["non-integer", reading(120.5, 70)],
  ["note too long", reading(120, 70, { note: "x".repeat(501) })],
  ["bad date", reading(120, 70, { measuredAt: "yesterday" })],
]) {
  r = await call("POST", "/api/readings", { cookie: ca, body });
  check(`reject ${name}`, r.status === 400, r);
}

r = await call("GET", "/api/readings", { cookie: ca });
check("list newest first", r.data.length === 2 && r.data[0].id === id2, r.data);
r = await call("GET", "/api/readings?q=" + encodeURIComponent("%"), { cookie: ca });
check("search '%' is literal", r.data.length === 1 && r.data[0].id === id2, r.data);
r = await call("GET", "/api/readings?q=morning", { cookie: ca });
check("search 'morning'", r.data.length === 1 && r.data[0].id === id1, r.data);
r = await call("GET", "/api/readings/hint", { cookie: ca });
check("hint normal", r.data.hint === "normal", r.data);

r = await call("GET", `/api/readings/${id1}`, { cookie: cb });
check("B cannot read A's reading", r.status === 404, r);
r = await call("GET", "/api/readings", { cookie: cb });
check("B sees no readings", Array.isArray(r.data) && r.data.length === 0, r);
r = await call("DELETE", `/api/readings/${id1}`, { cookie: cb });
check("B cannot delete A's reading", r.status === 404, r);
r = await call("DELETE", `/api/readings/${id2}`, { cookie: ca });
check("A deletes own reading", r.status === 204, r);
r = await call("GET", "/api/readings/hint", { cookie: ca });
check("hint elevated", r.data.hint === "elevated", r.data);
await call("POST", "/api/readings", { cookie: ca, body: reading(120, 90, { measuredAt: "2026-12-03T08:00:00Z" }) });
r = await call("GET", "/api/readings/hint", { cookie: ca });
check("hint high", r.data.hint === "high", r.data);

r = await call("POST", "/api/login", { body: "{bad" });
check("malformed JSON -> generic 400", r.status === 400 && !JSON.stringify(r.data).includes("at "), r);
r = await call("POST", "/api/readings", { cookie: ca, body: "x", headers: { "Content-Type": "text/plain" } });
check("non-JSON POST -> 415", r.status === 415, r);
r = await call("POST", "/api/readings", { cookie: ca, body: reading(120, 70), headers: { Origin: "https://evil.example" } });
check("cross-origin POST -> 403", r.status === 403, r);

r = await call("POST", "/api/login", { body: { email: a, password: "wrongpassword" } });
check("wrong password generic msg", r.status === 401 && r.data.error === "Invalid email or password", r);
r = await call("POST", "/api/login", { body: { email: `x-${rnd}@example.com`, password: "wrongpassword" } });
check("unknown user same msg", r.status === 401 && r.data.error === "Invalid email or password", r);
for (let i = 0; i < 4; i++) r = await call("POST", "/api/login", { body: { email: a, password: "wrongpassword" } });
r = await call("POST", "/api/login", { body: { email: a, password: "longpassword1" } });
check("rate limited after repeated failures", r.status === 429, r);

r = await call("POST", "/api/logout", { cookie: ca, body: {} });
r = await call("GET", "/api/me", { cookie: ca });
check("session invalid after logout", r.status === 401, r);

console.log(failures ? `${failures} FAILED` : "ALL PASSED");
process.exit(failures ? 1 : 0);
