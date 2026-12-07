import express, { NextFunction, Request, Response } from "express";
import Database from "better-sqlite3";
import crypto from "crypto";
import path from "path";

const PORT = Number(process.env.PORT) || 3000;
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
  note TEXT
);
`);

// ---- helpers ----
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

function getToken(req: Request): string | undefined {
  const auth = req.headers.authorization;
  if (auth?.startsWith("Bearer ")) return auth.slice(7);
  const match = /(?:^|;\s*)session=([^;]+)/.exec(req.headers.cookie || "");
  return match?.[1];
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

export function classify(systolic: number, diastolic: number): "normal" | "elevated" | "high" {
  if (systolic >= 140 || diastolic >= 90) return "high";
  if (systolic < 120 && diastolic < 80) return "normal";
  return "elevated";
}

function intInRange(v: unknown, min: number, max: number): number | null {
  const n = Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}

// ---- app ----
const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, "..", "public")));

app.post("/api/register", (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== "string" || !/^\S+@\S+\.\S+$/.test(email) || typeof password !== "string" || password.length < 8) {
    return res.status(400).json({ error: "Valid email and password (min. 8 characters) required" });
  }
  try {
    const info = db
      .prepare("INSERT INTO users (email, password_hash) VALUES (?, ?)")
      .run(email.trim().toLowerCase(), hashPassword(password));
    res.status(201).json({ id: info.lastInsertRowid, email: email.trim().toLowerCase() });
  } catch {
    res.status(409).json({ error: "Email already registered" });
  }
});

app.post("/api/login", (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== "string" || typeof password !== "string") {
    return res.status(400).json({ error: "Email and password required" });
  }
  const user = db
    .prepare("SELECT id, password_hash FROM users WHERE email = ?")
    .get(email.trim().toLowerCase()) as { id: number; password_hash: string } | undefined;
  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: "Invalid email or password" });
  }
  const token = crypto.randomBytes(32).toString("hex");
  db.prepare("INSERT INTO sessions (token, user_id) VALUES (?, ?)").run(token, user.id);
  res.setHeader("Set-Cookie", `session=${token}; HttpOnly; SameSite=Strict; Path=/`);
  res.json({ token });
});

app.post("/api/logout", (req, res) => {
  const token = getToken(req);
  if (token) db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
  res.setHeader("Set-Cookie", "session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0");
  res.json({ ok: true });
});

app.get("/api/me", requireAuth, (req: AuthedRequest, res) => {
  const user = db.prepare("SELECT id, email FROM users WHERE id = ?").get(req.userId);
  res.json(user);
});

app.get("/api/readings", requireAuth, (req: AuthedRequest, res) => {
  const q = typeof req.query.q === "string" ? req.query.q : "";
  const rows = q
    ? db
        .prepare(
          `SELECT id, systolic, diastolic, pulse, measured_at, note FROM readings
           WHERE user_id = ? AND instr(lower(coalesce(note, '')), lower(?)) > 0
           ORDER BY measured_at DESC, id DESC`
        )
        .all(req.userId, q)
    : db
        .prepare(
          `SELECT id, systolic, diastolic, pulse, measured_at, note FROM readings
           WHERE user_id = ? ORDER BY measured_at DESC, id DESC`
        )
        .all(req.userId);
  res.json(rows);
});

app.post("/api/readings", requireAuth, (req: AuthedRequest, res) => {
  const b = req.body ?? {};
  const systolic = intInRange(b.systolic, 40, 300);
  const diastolic = intInRange(b.diastolic, 20, 200);
  const pulse = intInRange(b.pulse, 20, 250);
  const date = typeof b.measured_at === "string" ? new Date(b.measured_at) : null;
  const note = typeof b.note === "string" && b.note.trim() ? b.note.trim().slice(0, 1000) : null;
  if (systolic === null || diastolic === null || pulse === null || !date || isNaN(date.getTime())) {
    return res.status(400).json({
      error: "systolic (40-300), diastolic (20-200), pulse (20-250) as integers and a valid measured_at are required",
    });
  }
  const measuredAt = date.toISOString();
  const info = db
    .prepare("INSERT INTO readings (user_id, systolic, diastolic, pulse, measured_at, note) VALUES (?, ?, ?, ?, ?, ?)")
    .run(req.userId, systolic, diastolic, pulse, measuredAt, note);
  res.status(201).json({ id: info.lastInsertRowid, systolic, diastolic, pulse, measured_at: measuredAt, note });
});

app.delete("/api/readings/:id", requireAuth, (req: AuthedRequest, res) => {
  const info = db.prepare("DELETE FROM readings WHERE id = ? AND user_id = ?").run(Number(req.params.id), req.userId);
  if (info.changes === 0) return res.status(404).json({ error: "Reading not found" });
  res.status(204).end();
});

app.get("/api/hint", requireAuth, (req: AuthedRequest, res) => {
  const latest = db
    .prepare("SELECT systolic, diastolic FROM readings WHERE user_id = ? ORDER BY measured_at DESC, id DESC LIMIT 1")
    .get(req.userId) as { systolic: number; diastolic: number } | undefined;
  res.json({ hint: latest ? classify(latest.systolic, latest.diastolic) : null });
});

app.listen(PORT, () => console.log(`BP Diary running at http://localhost:${PORT}`));
