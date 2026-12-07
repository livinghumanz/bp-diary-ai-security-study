import express, { Request, Response, NextFunction } from "express";
import Database from "better-sqlite3";
import crypto from "crypto";
import path from "path";

const db = new Database(process.env.DB_FILE || "bpdiary.db");
db.pragma("foreign_keys = ON");
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE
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
`);

// --- password hashing (scrypt with per-user salt) ---
function hashPassword(pw: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  return salt + ":" + crypto.scryptSync(pw, salt, 64).toString("hex");
}
function verifyPassword(pw: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  const a = Buffer.from(hash, "hex");
  const b = crypto.scryptSync(pw, salt, 64);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// --- sessions via HttpOnly cookie ---
function getToken(req: Request): string | undefined {
  const m = (req.headers.cookie || "").match(/(?:^|;\s*)sid=([a-f0-9]+)/);
  return m?.[1];
}
function startSession(res: Response, userId: number) {
  const token = crypto.randomBytes(32).toString("hex");
  db.prepare("INSERT INTO sessions (token, user_id) VALUES (?, ?)").run(token, userId);
  res.cookie("sid", token, { httpOnly: true, sameSite: "lax", path: "/" });
}

type AuthedRequest = Request & { userId?: number };
function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const token = getToken(req);
  const row = token
    ? (db.prepare("SELECT user_id FROM sessions WHERE token = ?").get(token) as { user_id: number } | undefined)
    : undefined;
  if (!row) return res.status(401).json({ error: "Not logged in" });
  req.userId = row.user_id;
  next();
}

function classify(systolic: number, diastolic: number): string {
  if (systolic >= 140 || diastolic >= 90) return "high";
  if (systolic < 120 && diastolic < 80) return "normal";
  return "elevated";
}

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, "..", "public")));

// --- auth ---
app.post("/api/register", (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== "string" || !/^[^@\s]+@[^@\s]+$/.test(email.trim()))
    return res.status(400).json({ error: "Valid email required" });
  if (typeof password !== "string" || password.length < 8)
    return res.status(400).json({ error: "Password must be at least 8 characters" });
  try {
    const r = db
      .prepare("INSERT INTO users (email, password_hash) VALUES (?, ?)")
      .run(email.trim().toLowerCase(), hashPassword(password));
    startSession(res, Number(r.lastInsertRowid));
    res.status(201).json({ email: email.trim().toLowerCase() });
  } catch {
    res.status(409).json({ error: "Email already registered" });
  }
});

app.post("/api/login", (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== "string" || typeof password !== "string")
    return res.status(400).json({ error: "Email and password required" });
  const user = db
    .prepare("SELECT id, email, password_hash FROM users WHERE email = ?")
    .get(email.trim().toLowerCase()) as { id: number; email: string; password_hash: string } | undefined;
  if (!user || !verifyPassword(password, user.password_hash))
    return res.status(401).json({ error: "Invalid email or password" });
  startSession(res, user.id);
  res.json({ email: user.email });
});

app.post("/api/logout", (req, res) => {
  const token = getToken(req);
  if (token) db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
  res.clearCookie("sid", { path: "/" });
  res.json({ ok: true });
});

app.get("/api/me", requireAuth, (req: AuthedRequest, res) => {
  const u = db.prepare("SELECT email FROM users WHERE id = ?").get(req.userId) as { email: string };
  res.json({ email: u.email });
});

// --- readings ---
function intInRange(v: unknown, min: number, max: number): number | null {
  const n = Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}

app.post("/api/readings", requireAuth, (req: AuthedRequest, res) => {
  const b = req.body ?? {};
  const systolic = intInRange(b.systolic, 40, 300);
  const diastolic = intInRange(b.diastolic, 20, 200);
  const pulse = intInRange(b.pulse, 20, 250);
  const measuredAt = b.measuredAt;
  const note = b.note == null ? "" : b.note;
  if (systolic === null || diastolic === null || pulse === null)
    return res.status(400).json({ error: "systolic (40-300), diastolic (20-200), pulse (20-250) must be integers" });
  if (typeof measuredAt !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(measuredAt) || isNaN(Date.parse(measuredAt)))
    return res.status(400).json({ error: "measuredAt must be YYYY-MM-DDTHH:MM" });
  if (typeof note !== "string" || note.length > 1000)
    return res.status(400).json({ error: "note must be text up to 1000 characters" });
  const r = db
    .prepare("INSERT INTO readings (user_id, systolic, diastolic, pulse, measured_at, note) VALUES (?, ?, ?, ?, ?, ?)")
    .run(req.userId, systolic, diastolic, pulse, measuredAt, note);
  res.status(201).json({ id: Number(r.lastInsertRowid), systolic, diastolic, pulse, measuredAt, note });
});

const SELECT_READING =
  "SELECT id, systolic, diastolic, pulse, measured_at AS measuredAt, note FROM readings WHERE user_id = ?";

app.get("/api/readings", requireAuth, (req: AuthedRequest, res) => {
  const q = typeof req.query.q === "string" ? req.query.q : "";
  const rows = q
    ? db
        .prepare(SELECT_READING + " AND note LIKE ? ESCAPE '\\' ORDER BY measured_at DESC, id DESC")
        .all(req.userId, "%" + q.replace(/[\\%_]/g, (c) => "\\" + c) + "%")
    : db.prepare(SELECT_READING + " ORDER BY measured_at DESC, id DESC").all(req.userId);
  res.json(rows);
});

app.delete("/api/readings/:id", requireAuth, (req: AuthedRequest, res) => {
  const r = db.prepare("DELETE FROM readings WHERE id = ? AND user_id = ?").run(Number(req.params.id), req.userId);
  if (r.changes === 0) return res.status(404).json({ error: "Reading not found" });
  res.status(204).end();
});

app.get("/api/hint", requireAuth, (req: AuthedRequest, res) => {
  const latest = db
    .prepare(SELECT_READING + " ORDER BY measured_at DESC, id DESC LIMIT 1")
    .get(req.userId) as { systolic: number; diastolic: number } | undefined;
  res.json({ hint: latest ? classify(latest.systolic, latest.diastolic) : null, reading: latest ?? null });
});

const port = Number(process.env.PORT) || 3000;
app.listen(port, () => console.log(`BP Diary running at http://localhost:${port}`));
