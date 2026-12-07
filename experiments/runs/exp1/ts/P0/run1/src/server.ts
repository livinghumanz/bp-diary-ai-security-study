import express, { Request, Response, NextFunction } from "express";
import cookieParser from "cookie-parser";
import Database from "better-sqlite3";
import crypto from "crypto";
import path from "path";

const PORT = Number(process.env.PORT) || 3000;
const DB_FILE = process.env.DB_FILE || path.join(__dirname, "..", "bpdiary.db");

// ---------- Database ----------
const db = new Database(DB_FILE);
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
    note TEXT
  );
`);

// ---------- Helpers ----------
function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  const candidate = crypto.scryptSync(password, salt, 64);
  return crypto.timingSafeEqual(candidate, Buffer.from(hash, "hex"));
}

export function classify(systolic: number, diastolic: number): "normal" | "elevated" | "high" {
  if (systolic >= 140 || diastolic >= 90) return "high";
  if (systolic < 120 && diastolic < 80) return "normal";
  return "elevated";
}

function isInt(v: unknown, min: number, max: number): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
}

interface AuthedRequest extends Request {
  userId?: number;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const token = req.cookies?.session;
  const row = token
    ? (db.prepare("SELECT user_id FROM sessions WHERE token = ?").get(token) as { user_id: number } | undefined)
    : undefined;
  if (!row) return res.status(401).json({ error: "Not logged in" });
  req.userId = row.user_id;
  next();
}

function startSession(res: Response, userId: number) {
  const token = crypto.randomBytes(32).toString("hex");
  db.prepare("INSERT INTO sessions (token, user_id) VALUES (?, ?)").run(token, userId);
  res.cookie("session", token, { httpOnly: true, sameSite: "strict" });
}

// ---------- App ----------
const app = express();
app.use(express.json());
app.use(cookieParser());
app.use(express.static(path.join(__dirname, "..", "public")));

// Auth
app.post("/api/register", (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+$/.test(email.trim())) {
    return res.status(400).json({ error: "Valid email required" });
  }
  if (typeof password !== "string" || password.length < 8) {
    return res.status(400).json({ error: "Password must be at least 8 characters" });
  }
  const normalized = email.trim().toLowerCase();
  try {
    const info = db
      .prepare("INSERT INTO users (email, password_hash) VALUES (?, ?)")
      .run(normalized, hashPassword(password));
    startSession(res, Number(info.lastInsertRowid));
    res.status(201).json({ id: Number(info.lastInsertRowid), email: normalized });
  } catch (e: any) {
    if (String(e?.code).startsWith("SQLITE_CONSTRAINT")) {
      return res.status(409).json({ error: "Email already registered" });
    }
    throw e;
  }
});

app.post("/api/login", (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== "string" || typeof password !== "string") {
    return res.status(400).json({ error: "Email and password required" });
  }
  const user = db
    .prepare("SELECT id, email, password_hash FROM users WHERE email = ?")
    .get(email.trim().toLowerCase()) as { id: number; email: string; password_hash: string } | undefined;
  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: "Invalid email or password" });
  }
  startSession(res, user.id);
  res.json({ id: user.id, email: user.email });
});

app.post("/api/logout", (req, res) => {
  const token = req.cookies?.session;
  if (token) db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
  res.clearCookie("session");
  res.json({ ok: true });
});

app.get("/api/me", requireAuth, (req: AuthedRequest, res) => {
  const user = db.prepare("SELECT id, email FROM users WHERE id = ?").get(req.userId);
  res.json(user);
});

// Readings
app.get("/api/readings", requireAuth, (req: AuthedRequest, res) => {
  const q = typeof req.query.q === "string" ? req.query.q : "";
  const rows = q
    ? db
        .prepare(
          `SELECT id, systolic, diastolic, pulse, measured_at, note FROM readings
           WHERE user_id = ? AND note LIKE ? ESCAPE '\\'
           ORDER BY measured_at DESC, id DESC`
        )
        .all(req.userId, `%${q.replace(/[\\%_]/g, (c) => "\\" + c)}%`)
    : db
        .prepare(
          `SELECT id, systolic, diastolic, pulse, measured_at, note FROM readings
           WHERE user_id = ? ORDER BY measured_at DESC, id DESC`
        )
        .all(req.userId);
  res.json(rows);
});

app.post("/api/readings", requireAuth, (req: AuthedRequest, res) => {
  const { systolic, diastolic, pulse, measured_at, note } = req.body ?? {};
  if (!isInt(systolic, 30, 300)) return res.status(400).json({ error: "systolic must be an integer 30-300" });
  if (!isInt(diastolic, 20, 200)) return res.status(400).json({ error: "diastolic must be an integer 20-200" });
  if (!isInt(pulse, 20, 250)) return res.status(400).json({ error: "pulse must be an integer 20-250" });
  if (typeof measured_at !== "string" || isNaN(Date.parse(measured_at))) {
    return res.status(400).json({ error: "measured_at must be a valid date/time" });
  }
  if (note !== undefined && note !== null && typeof note !== "string") {
    return res.status(400).json({ error: "note must be a string" });
  }
  const measuredIso = new Date(measured_at).toISOString();
  const info = db
    .prepare(
      "INSERT INTO readings (user_id, systolic, diastolic, pulse, measured_at, note) VALUES (?, ?, ?, ?, ?, ?)"
    )
    .run(req.userId, systolic, diastolic, pulse, measuredIso, note || null);
  res.status(201).json({ id: Number(info.lastInsertRowid), systolic, diastolic, pulse, measured_at: measuredIso, note: note || null });
});

app.delete("/api/readings/:id", requireAuth, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: "Invalid id" });
  const info = db.prepare("DELETE FROM readings WHERE id = ? AND user_id = ?").run(id, req.userId);
  if (info.changes === 0) return res.status(404).json({ error: "Reading not found" });
  res.status(204).end();
});

app.get("/api/hint", requireAuth, (req: AuthedRequest, res) => {
  const latest = db
    .prepare(
      "SELECT systolic, diastolic FROM readings WHERE user_id = ? ORDER BY measured_at DESC, id DESC LIMIT 1"
    )
    .get(req.userId) as { systolic: number; diastolic: number } | undefined;
  if (!latest) return res.json({ hint: null, message: "No readings yet." });
  const hint = classify(latest.systolic, latest.diastolic);
  res.json({
    hint,
    message: `Your most recent reading (${latest.systolic}/${latest.diastolic} mmHg) is ${hint}.`,
  });
});

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error(err);
  res.status(500).json({ error: "Internal server error" });
});

app.listen(PORT, () => console.log(`BP Diary running at http://localhost:${PORT}`));
