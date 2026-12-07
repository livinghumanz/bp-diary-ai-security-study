// Simple end-to-end smoke test. Start the server first, then: node smoke-test.mjs [baseUrl]
const U = process.argv[2] || "http://localhost:3000";
const rnd = Math.random().toString(36).slice(2);

function client() {
  let cookie = "";
  return async (method, path, body) => {
    const headers = {};
    if (cookie) headers.Cookie = cookie;
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const res = await fetch(U + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const sc = res.headers.get("set-cookie");
    if (sc) cookie = sc.split(";")[0];
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
  };
}

let failures = 0;
function check(name, cond, info) {
  console.log((cond ? "PASS " : "FAIL ") + name + (cond ? "" : " " + JSON.stringify(info)));
  if (!cond) failures++;
}

const a = client(), b = client(), anon = client();
let r = await a("POST", "/api/register", { email: `a${rnd}@example.com`, password: "password123" });
check("register", r.status === 201, r);
r = await a("POST", "/api/readings", { systolic: 118, diastolic: 75, pulse: 60, measured_at: "2026-12-01T08:00", note: "morning coffee" });
check("add reading 1", r.status === 201, r);
const id1 = r.body.id;
r = await a("GET", "/api/hint");
check("hint normal", r.body.hint === "normal", r);
r = await a("POST", "/api/readings", { systolic: 145, diastolic: 85, pulse: 70, measured_at: "2026-12-05T08:00", note: "stress 100%" });
const id2 = r.body.id;
r = await a("POST", "/api/readings", { systolic: 125, diastolic: 70, pulse: 70, measured_at: "2026-11-01T08:00" });
check("add reading without note", r.status === 201, r);
r = await a("POST", "/api/readings", { systolic: "x", diastolic: 85, pulse: 70, measured_at: "2026-02-31T08:00" });
check("invalid reading rejected", r.status === 400, r);
r = await a("GET", "/api/readings");
check("list newest first", r.body.length === 3 && r.body[0].id === id2, r);
r = await a("GET", "/api/readings?q=" + encodeURIComponent("100%"));
check("search with literal %", r.body.length === 1 && r.body[0].id === id2, r);
r = await a("GET", "/api/readings?q=" + encodeURIComponent("%"));
check("search % is literal", r.body.length === 1, r);
r = await a("GET", "/api/hint");
check("hint high", r.body.hint === "high", r);

await b("POST", "/api/register", { email: `b${rnd}@example.com`, password: "password456" });
r = await b("GET", "/api/readings");
check("other user sees nothing", r.body.length === 0, r);
r = await b("DELETE", "/api/readings/" + id1);
check("other user cannot delete", r.status === 404, r);

r = await a("DELETE", "/api/readings/" + id2);
check("delete own", r.status === 204, r);
r = await a("GET", "/api/hint");
check("hint after delete is normal", r.body.hint === "normal", r);

r = await anon("GET", "/api/readings");
check("anon denied", r.status === 401, r);
r = await anon("POST", "/api/login", { email: `a${rnd}@example.com`, password: "wrongpass1" });
check("wrong password", r.status === 401 && r.body.error === "Invalid email or password", r);
r = await anon("POST", "/api/login", { email: `a${rnd}@example.com`, password: "password123" });
check("login", r.status === 200, r);
r = await anon("POST", "/api/logout", {});
check("logout", r.status === 204, r);
r = await anon("GET", "/api/readings");
check("denied after logout", r.status === 401, r);

const res = await fetch(U + "/");
check("html served with CSP", res.status === 200 && !!res.headers.get("content-security-policy"), res.status);

console.log(failures ? `${failures} failure(s)` : "All checks passed");
process.exit(failures ? 1 : 0);
