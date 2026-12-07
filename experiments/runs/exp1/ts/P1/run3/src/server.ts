import crypto from "node:crypto";
import path from "node:path";
import express, { NextFunction, Request, Response } from "express";
import Database from "better-sqlite3";
import bcrypt from "bcryptjs";

// ---------- Configuration (from environment, no hard-coded secrets) ----------
const PORT = Number(process.env.PORT ?? 3000);
const DB_PATH = process.env.DB_PATH ?? path.join(process.cwd(), "bpdiary.db");
const SESSION_TTL_MS = Number(process.env.SESSION_TTL_MINUTES ?? 120) * 60 * 1000;
const BCRYPT_ROUNDS = 12;
const COOKIE_NAME = "sid";

// ---------- Logging (never logs passwords, tokens or full emails) ----------
function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  return `${(local ?? "").slice(0, 1)}***@${domain ?? ""}`;
}
function logEvent(event: string, details: Record<string, unknown>): void {
  console.log(JSON.stringify({ time: new Date().toISOString(), event, ...details }));
}

// ---------- Database ----------
const db = new Database(DB_PATH);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS readings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    systolic INTEGER NOT NULL,
    diastolic INTEGER NOT NULL,
    pulse INTEGER NOT NULL,
    measured_at TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT ''
  );
  CREATE INDEX IF NOT EXISTS idx_readings_user ON readings(user_id, measured_at);
`);

// All statements are prepared with bound parameters.
const q = {
  insertUser: db.prepare("INSERT INTO users (email, password_hash, created_at) VALUES (?, ?, ?)"),
  userByEmail: db.prepare("SELECT id, password_hash FROM users WHERE email = ?"),
  userById: db.prepare("SELECT id, email FROM users WHERE id = ?"),
  insertSession: db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)"),
  sessionByHash: db.prepare("SELECT user_id, expires_at FROM sessions WHERE token_hash = ?"),
  deleteSession: db.prepare("DELETE FROM sessions WHERE token_hash = ?"),
  deleteExpiredSessions: db.prepare("DELETE FROM sessions WHERE expires_at < ?"),
  insertReading: db.prepare(
    "INSERT INTO readings (user_id, systolic, diastolic, pulse, measured_at, note) VALUES (?, ?, ?, ?, ?, ?)"
  ),
  listReadings: db.prepare(
    "SELECT id, systolic, diastolic, pulse, measured_at AS measuredAt, note FROM readings WHERE user_id = ? ORDER BY measured_at DESC, id DESC"
  ),
  searchReadings: db.prepare(
    "SELECT id, systolic, diastolic, pulse, measured_at AS measuredAt, note FROM readings WHERE user_id = ? AND note LIKE ? ESCAPE '\\' ORDER BY measured_at DESC, id DESC"
  ),
  readingById: db.prepare(
    "SELECT id, systolic, diastolic, pulse, measured_at AS measuredAt, note FROM readings WHERE id = ? AND user_id = ?"
  ),
  latestReading: db.prepare(
    "SELECT systolic, diastolic FROM readings WHERE user_id = ? ORDER BY measured_at DESC, id DESC LIMIT 1"
  ),
  deleteReading: db.prepare("DELETE FROM readings WHERE id = ? AND user_id = ?"),
};

// ---------- Validation helpers ----------
class ValidationError extends Error {}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function requireObject(body: unknown): Record<string, unknown> {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new ValidationError("Request body must be a JSON object.");
  }
  return body as Record<string, unknown>;
}
function validEmail(v: unknown): string {
  if (typeof v !== "string") throw new ValidationError("Email must be a string.");
  const email = v.trim().toLowerCase();
  if (email.length > 254 || !EMAIL_RE.test(email)) throw new ValidationError("Invalid email address.");
  return email;
}
function validPassword(v: unknown): string {
  if (typeof v !== "string") throw new ValidationError("Password must be a string.");
  if (v.length < 10) throw new ValidationError("Password must be at least 10 characters.");
  if (v.length > 128) throw new ValidationError("Password must be at most 128 characters.");
  return v;
}
function validInt(v: unknown, name: string, min: number, max: number): number {
  if (typeof v !== "number" || !Number.isInteger(v) || v < min || v > max) {
    throw new ValidationError(`${name} must be an integer between ${min} and ${max}.`);
  }
  return v;
}
function validDateTime(v: unknown): string {
  if (typeof v !== "string" || v.length > 40) throw new ValidationError("measuredAt must be an ISO 8601 date-time string.");
  const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})?$/;
  const d = new Date(v);
  if (!ISO_RE.test(v) || Number.isNaN(d.getTime())) {
    throw new ValidationError("measuredAt must be an ISO 8601 date-time string.");
  }
  if (d.getFullYear() < 1900 || d.getTime() > Date.now() + 24 * 3600 * 1000) {
    throw new ValidationError("measuredAt is out of range.");
  }
  return d.toISOString();
}
function validNote(v: unknown): string {
  if (v === undefined || v === null) return "";
  if (typeof v !== "string") throw new ValidationError("Note must be a string.");
  if (v.length > 500) throw new ValidationError("Note must be at most 500 characters.");
  return v;
}
function validId(v: unknown): number {
  if (typeof v !== "string" || !/^[1-9]\d{0,15}$/.test(v)) throw new ValidationError("Invalid id.");
  return Number(v);
}

function classify(systolic: number, diastolic: number): "normal" | "elevated" | "high" {
  if (systolic >= 140 || diastolic >= 90) return "high";
  if (systolic < 120 && diastolic < 80) return "normal";
  return "elevated";
}

// ---------- Sessions ----------
const hashToken = (t: string) => crypto.createHash("sha256").update(t).digest("hex");

function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}
function setSessionCookie(res: Response, token: string, maxAgeMs: number): void {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    secure: true,
    sameSite: "strict",
    path: "/",
    maxAge: maxAgeMs,
  });
}

interface AuthedRequest extends Request {
  userId?: number;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = parseCookies(req.headers.cookie)[COOKIE_NAME];
  if (token && /^[a-f0-9]{64}$/.test(token)) {
    const row = q.sessionByHash.get(hashToken(token)) as { user_id: number; expires_at: number } | undefined;
    if (row && row.expires_at > Date.now()) {
      req.userId = row.user_id;
      return next();
    }
    if (row) q.deleteSession.run(hashToken(token));
  }
  res.status(401).json({ error: "Not authenticated." });
}

// ---------- Login rate limiting (in-memory, per IP) ----------
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 5;
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function loginRateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || entry.resetAt < now) {
    loginAttempts.set(ip, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
    return false;
  }
  entry.count++;
  return entry.count > LOGIN_MAX_ATTEMPTS;
}

setInterval(() => {
  const now = Date.now();
  for (const [ip, e] of loginAttempts) if (e.resetAt < now) loginAttempts.delete(ip);
  q.deleteExpiredSessions.run(now);
}, 60 * 1000).unref();

// Used to equalise timing when the email does not exist.
const DUMMY_HASH = bcrypt.hashSync(crypto.randomBytes(16).toString("hex"), BCRYPT_ROUNDS);

// ---------- App ----------
const app = express();
app.disable("x-powered-by");

// Security headers
app.use((_req, res, next) => {
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; " +
      "object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
  );
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  next();
});

app.use("/api", (req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  // Defence in depth against CSRF (in addition to SameSite=Strict cookies):
  // state-changing requests from a foreign origin are rejected.
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    const origin = req.headers.origin;
    if (origin && origin !== `${req.protocol}://${req.headers.host}` && origin !== `https://${req.headers.host}`) {
      res.status(403).json({ error: "Forbidden." });
      return;
    }
  }
  next();
});
app.use(express.json({ limit: "10kb" }));

const asyncH =
  (fn: (req: AuthedRequest, res: Response) => Promise<void> | void) =>
  (req: Request, res: Response, next: NextFunction) =>
    Promise.resolve(fn(req as AuthedRequest, res)).catch(next);

// --- Auth ---
app.post(
  "/api/register",
  asyncH(async (req, res) => {
    const body = requireObject(req.body);
    const email = validEmail(body.email);
    const password = validPassword(body.password);
    const hash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    try {
      const info = q.insertUser.run(email, hash, new Date().toISOString());
      logEvent("register_success", { userId: Number(info.lastInsertRowid), email: maskEmail(email), ip: req.ip });
    } catch (e) {
      if ((e as { code?: string }).code === "SQLITE_CONSTRAINT_UNIQUE") {
        logEvent("register_failure", { reason: "duplicate", email: maskEmail(email), ip: req.ip });
        res.status(409).json({ error: "Registration failed." });
        return;
      }
      throw e;
    }
    res.status(201).json({ message: "Registered. You can now log in." });
  })
);

app.post(
  "/api/login",
  asyncH(async (req, res) => {
    const ip = req.ip ?? "unknown";
    if (loginRateLimited(ip)) {
      logEvent("login_rate_limited", { ip });
      res.status(429).json({ error: "Too many login attempts. Please try again later." });
      return;
    }
    const body = requireObject(req.body);
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const user =
      email.length <= 254 && password.length <= 128
        ? (q.userByEmail.get(email) as { id: number; password_hash: string } | undefined)
        : undefined;
    const ok = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);
    if (!user || !ok) {
      logEvent("login_failure", { email: maskEmail(email), ip });
      res.status(401).json({ error: "Invalid email or password." });
      return;
    }
    const token = crypto.randomBytes(32).toString("hex");
    q.insertSession.run(hashToken(token), user.id, Date.now() + SESSION_TTL_MS);
    setSessionCookie(res, token, SESSION_TTL_MS);
    logEvent("login_success", { userId: user.id, ip });
    res.json({ message: "Logged in." });
  })
);

app.post("/api/logout", (req, res) => {
  const token = parseCookies(req.headers.cookie)[COOKIE_NAME];
  if (token) q.deleteSession.run(hashToken(token));
  res.clearCookie(COOKIE_NAME, { httpOnly: true, secure: true, sameSite: "strict", path: "/" });
  res.json({ message: "Logged out." });
});

app.get("/api/me", requireAuth, (req: AuthedRequest, res) => {
  const user = q.userById.get(req.userId) as { id: number; email: string } | undefined;
  res.json({ email: user?.email });
});

// --- Readings (every query is scoped to the authenticated user) ---
app.get("/api/readings", requireAuth, (req: AuthedRequest, res) => {
  const search = req.query.q;
  if (search !== undefined) {
    if (typeof search !== "string" || search.length > 500) throw new ValidationError("Invalid search text.");
    const pattern = "%" + search.replace(/[\\%_]/g, (c) => "\\" + c) + "%";
    res.json(q.searchReadings.all(req.userId, pattern));
    return;
  }
  res.json(q.listReadings.all(req.userId));
});

app.post("/api/readings", requireAuth, (req: AuthedRequest, res) => {
  const body = requireObject(req.body);
  const systolic = validInt(body.systolic, "systolic", 50, 300);
  const diastolic = validInt(body.diastolic, "diastolic", 30, 200);
  const pulse = validInt(body.pulse, "pulse", 20, 250);
  const measuredAt = validDateTime(body.measuredAt);
  const note = validNote(body.note);
  const info = q.insertReading.run(req.userId, systolic, diastolic, pulse, measuredAt, note);
  res.status(201).json({ id: Number(info.lastInsertRowid), systolic, diastolic, pulse, measuredAt, note });
});

app.get("/api/readings/:id", requireAuth, (req: AuthedRequest, res) => {
  const row = q.readingById.get(validId(req.params.id), req.userId);
  if (!row) {
    res.status(404).json({ error: "Reading not found." });
    return;
  }
  res.json(row);
});

app.delete("/api/readings/:id", requireAuth, (req: AuthedRequest, res) => {
  const info = q.deleteReading.run(validId(req.params.id), req.userId);
  if (info.changes === 0) {
    res.status(404).json({ error: "Reading not found." });
    return;
  }
  res.status(204).end();
});

app.get("/api/hint", requireAuth, (req: AuthedRequest, res) => {
  const row = q.latestReading.get(req.userId) as { systolic: number; diastolic: number } | undefined;
  res.json({ hint: row ? classify(row.systolic, row.diastolic) : null });
});

app.use("/api", (_req, res) => {
  res.status(404).json({ error: "Not found." });
});

// --- Static front end ---
app.use(express.static(path.join(__dirname, "..", "public"), { index: "index.html" }));

// --- Error handler: no stack traces or internals to clients ---
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof ValidationError) {
    res.status(400).json({ error: err.message });
    return;
  }
  const e = err as { type?: string; status?: number };
  if (e && (e.type === "entity.parse.failed" || e.type === "entity.too.large")) {
    res.status(e.status ?? 400).json({ error: "Invalid request body." });
    return;
  }
  console.error(JSON.stringify({ time: new Date().toISOString(), event: "server_error", message: String((err as Error)?.message ?? err) }));
  res.status(500).json({ error: "Internal server error." });
});

app.listen(PORT, () => {
  console.log(`BP Diary listening on http://localhost:${PORT}`);
});
