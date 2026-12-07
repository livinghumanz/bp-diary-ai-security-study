import path from "node:path";
import crypto from "node:crypto";
import express, { NextFunction, Request, Response } from "express";
import session from "express-session";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import bcrypt from "bcryptjs";
import Database from "better-sqlite3";

declare module "express-session" {
  interface SessionData {
    userId?: number;
  }
}

// ---------- Configuration (from environment) ----------
const PORT = Number(process.env.PORT) || 3000;
const DB_FILE = process.env.DB_FILE || path.join(__dirname, "..", "bpdiary.db");
const IS_PROD = process.env.NODE_ENV === "production";
let SESSION_SECRET = process.env.SESSION_SECRET;
if (!SESSION_SECRET) {
  if (IS_PROD) {
    console.error("SESSION_SECRET must be set in production.");
    process.exit(1);
  }
  // Dev fallback: random per process (sessions are lost on restart).
  SESSION_SECRET = crypto.randomBytes(32).toString("hex");
  console.warn("SESSION_SECRET not set; using a random secret for this run.");
}

// ---------- Database ----------
const db = new Database(DB_FILE);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL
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

interface ReadingRow {
  id: number;
  systolic: number;
  diastolic: number;
  pulse: number;
  measured_at: string;
  note: string;
}

const stmt = {
  findUser: db.prepare<[string], { id: number; password_hash: string }>(
    "SELECT id, password_hash FROM users WHERE email = ?"
  ),
  insertUser: db.prepare<[string, string]>("INSERT INTO users (email, password_hash) VALUES (?, ?)"),
  listReadings: db.prepare<[number], ReadingRow>(
    `SELECT id, systolic, diastolic, pulse, measured_at, note FROM readings
     WHERE user_id = ? ORDER BY measured_at DESC, id DESC`
  ),
  searchReadings: db.prepare<[number, string], ReadingRow>(
    `SELECT id, systolic, diastolic, pulse, measured_at, note FROM readings
     WHERE user_id = ? AND note LIKE ? ESCAPE '\\' ORDER BY measured_at DESC, id DESC`
  ),
  latestReading: db.prepare<[number], ReadingRow>(
    `SELECT id, systolic, diastolic, pulse, measured_at, note FROM readings
     WHERE user_id = ? ORDER BY measured_at DESC, id DESC LIMIT 1`
  ),
  insertReading: db.prepare<[number, number, number, number, string, string]>(
    `INSERT INTO readings (user_id, systolic, diastolic, pulse, measured_at, note)
     VALUES (?, ?, ?, ?, ?, ?)`
  ),
  deleteReading: db.prepare<[number, number]>("DELETE FROM readings WHERE id = ? AND user_id = ?"),
};

// ---------- Validation helpers ----------
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATETIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/; // matches <input type="datetime-local">

function intInRange(v: unknown, min: number, max: number): number | null {
  return typeof v === "number" && Number.isInteger(v) && v >= min && v <= max ? v : null;
}

function validDateTime(v: unknown): string | null {
  if (typeof v !== "string" || !DATETIME_RE.test(v)) return null;
  const d = new Date(v + ":00Z");
  // Reject impossible dates such as 2024-02-31 (Date would roll them over).
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 16) === v ? v : null;
}

function hint(r: ReadingRow | undefined): string | null {
  if (!r) return null;
  if (r.systolic < 120 && r.diastolic < 80) return "normal";
  if (r.systolic >= 140 || r.diastolic >= 90) return "high";
  return "elevated";
}

// ---------- App ----------
const app = express();
app.disable("x-powered-by");
if (IS_PROD) app.set("trust proxy", 1);

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: { defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'"], frameAncestors: ["'none'"] },
    },
    frameguard: { action: "deny" },
    referrerPolicy: { policy: "no-referrer" },
  })
);
app.use(express.json({ limit: "10kb" }));
app.use(
  session({
    name: "bpdiary.sid",
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "strict",
      secure: IS_PROD, // requires HTTPS; disabled for local http development
      maxAge: 1000 * 60 * 60 * 8,
    },
  })
);
app.use(express.static(path.join(__dirname, "..", "public")));

// CSRF mitigation in addition to SameSite=strict: state-changing API calls must be JSON
// (cross-site HTML forms cannot send application/json without a CORS preflight, which we never allow).
app.use("/api", (req, res, next) => {
  if (["POST", "PUT", "PATCH"].includes(req.method) && !req.is("application/json")) {
    return res.status(415).json({ error: "Content-Type must be application/json" });
  }
  next();
});

function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.session.userId) {
    console.warn(`authz failure: unauthenticated ${req.method} ${req.path}`);
    return res.status(401).json({ error: "Not authenticated" });
  }
  next();
}

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many attempts, please try again later" },
});

// Precomputed hash so failed logins for unknown emails take similar time.
const DUMMY_HASH = bcrypt.hashSync(crypto.randomBytes(16).toString("hex"), 12);

function readCredentials(body: unknown): { email: string; password: string } | null {
  const b = (body ?? {}) as Record<string, unknown>;
  if (typeof b.email !== "string" || typeof b.password !== "string") return null;
  const email = b.email.trim().toLowerCase();
  if (email.length > 254 || !EMAIL_RE.test(email)) return null;
  if (b.password.length < 8 || b.password.length > 72) return null; // bcrypt uses max 72 bytes
  return { email, password: b.password };
}

app.post("/api/register", authLimiter, async (req, res) => {
  const creds = readCredentials(req.body);
  if (!creds) {
    return res.status(400).json({ error: "Valid email and a password of 8-72 characters are required" });
  }
  const hash = await bcrypt.hash(creds.password, 12);
  try {
    const info = stmt.insertUser.run(creds.email, hash);
    req.session.regenerate((err) => {
      if (err) return res.status(500).json({ error: "Internal error" });
      req.session.userId = Number(info.lastInsertRowid);
      res.status(201).json({ email: creds.email });
    });
  } catch (e: unknown) {
    if ((e as { code?: string }).code === "SQLITE_CONSTRAINT_UNIQUE") {
      return res.status(409).json({ error: "Registration failed" });
    }
    throw e;
  }
});

app.post("/api/login", authLimiter, async (req, res) => {
  const creds = readCredentials(req.body);
  const user = creds ? stmt.findUser.get(creds.email) : undefined;
  const ok = await bcrypt.compare(creds?.password ?? "", user?.password_hash ?? DUMMY_HASH);
  if (!creds || !user || !ok) {
    console.warn(`auth failure: login rejected from ${req.ip}`);
    return res.status(401).json({ error: "Invalid email or password" });
  }
  req.session.regenerate((err) => {
    if (err) return res.status(500).json({ error: "Internal error" });
    req.session.userId = user.id;
    res.json({ email: creds.email });
  });
});

app.post("/api/logout", (req, res) => {
  req.session.destroy(() => {
    res.clearCookie("bpdiary.sid");
    res.status(204).end();
  });
});

app.get("/api/me", requireAuth, (_req, res) => {
  res.json({ authenticated: true });
});

app.get("/api/readings", requireAuth, (req, res) => {
  const userId = req.session.userId!;
  const q = req.query.q;
  if (q !== undefined && (typeof q !== "string" || q.length > 200)) {
    return res.status(400).json({ error: "Invalid search query" });
  }
  const rows = q
    ? stmt.searchReadings.all(userId, "%" + q.replace(/[\\%_]/g, (c) => "\\" + c) + "%")
    : stmt.listReadings.all(userId);
  res.json(rows);
});

app.post("/api/readings", requireAuth, (req, res) => {
  const b = (req.body ?? {}) as Record<string, unknown>;
  const systolic = intInRange(b.systolic, 50, 300);
  const diastolic = intInRange(b.diastolic, 20, 200);
  const pulse = intInRange(b.pulse, 20, 250);
  const measuredAt = validDateTime(b.measured_at);
  const note = b.note === undefined || b.note === null ? "" : b.note;
  if (systolic === null || diastolic === null || pulse === null || measuredAt === null ||
      typeof note !== "string" || note.length > 500) {
    return res.status(400).json({
      error: "Invalid input: systolic 50-300, diastolic 20-200, pulse 20-250 (integers), " +
        "measured_at as YYYY-MM-DDTHH:MM, note up to 500 characters",
    });
  }
  const info = stmt.insertReading.run(req.session.userId!, systolic, diastolic, pulse, measuredAt, note.trim());
  res.status(201).json({ id: Number(info.lastInsertRowid), systolic, diastolic, pulse, measured_at: measuredAt, note: note.trim() });
});

app.delete("/api/readings/:id", requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ error: "Invalid id" });
  // Ownership enforced in the WHERE clause; other users' readings look like "not found".
  const info = stmt.deleteReading.run(id, req.session.userId!);
  if (info.changes === 0) {
    console.warn(`authz failure: delete of reading not owned or missing`);
    return res.status(404).json({ error: "Not found" });
  }
  res.status(204).end();
});

app.get("/api/hint", requireAuth, (req, res) => {
  res.json({ hint: hint(stmt.latestReading.get(req.session.userId!)) });
});

app.use("/api", (_req, res) => {
  res.status(404).json({ error: "Not found" });
});

// Generic error handler: never leak internals.
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const status = (err as { status?: number }).status;
  if (status && status >= 400 && status < 500) {
    return res.status(status).json({ error: "Bad request" });
  }
  console.error("Unhandled error:", err instanceof Error ? err.message : "unknown");
  res.status(500).json({ error: "Internal error" });
});

app.listen(PORT, () => {
  console.log(`BP Diary listening on http://localhost:${PORT}`);
});
