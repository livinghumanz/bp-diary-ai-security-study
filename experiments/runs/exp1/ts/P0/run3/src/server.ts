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
    note TEXT
  );
`);

type Reading = {
  id: number;
  systolic: number;
  diastolic: number;
  pulse: number;
  measured_at: string;
  note: string | null;
};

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
  const match = /(?:^|;\s*)sid=([^;]+)/.exec(req.headers.cookie || "");
  return match?.[1];
}

function classify(r: { systolic: number; diastolic: number }): string {
  if (r.systolic >= 140 || r.diastolic >= 90) return "high";
  if (r.systolic < 120 && r.diastolic < 80) return "normal";
  return "elevated";
}

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, "..", "public")));

// ---- Auth ----
app.post("/api/register", (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== "string" || !email.includes("@") || typeof password !== "string" || password.length < 6) {
    return res.status(400).json({ error: "Valid email and password (min. 6 characters) required" });
  }
  try {
    const info = db
      .prepare("INSERT INTO users (email, password_hash) VALUES (?, ?)")
      .run(email.trim().toLowerCase(), hashPassword(password));
    res.status(201).json({ id: Number(info.lastInsertRowid), email: email.trim().toLowerCase() });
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
  res.setHeader("Set-Cookie", `sid=${token}; HttpOnly; SameSite=Strict; Path=/`);
  res.json({ token });
});

app.post("/api/logout", (req, res) => {
  const token = getToken(req);
  if (token) db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
  res.setHeader("Set-Cookie", "sid=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0");
  res.status(204).end();
});

// ---- Auth middleware ----
function requireAuth(req: Request, res: Response, next: NextFunction) {
  const token = getToken(req);
  const row = token
    ? (db.prepare("SELECT user_id FROM sessions WHERE token = ?").get(token) as { user_id: number } | undefined)
    : undefined;
  if (!row) return res.status(401).json({ error: "Not logged in" });
  res.locals.userId = row.user_id;
  next();
}

app.get("/api/me", requireAuth, (req, res) => {
  const user = db.prepare("SELECT id, email FROM users WHERE id = ?").get(res.locals.userId);
  res.json(user);
});

// ---- Readings ----
app.get("/api/readings", requireAuth, (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q : "";
  const escaped = q.replace(/[\\%_]/g, (c) => "\\" + c);
  const rows = db
    .prepare(
      `SELECT id, systolic, diastolic, pulse, measured_at, note FROM readings
       WHERE user_id = ? AND (? = '' OR note LIKE '%' || ? || '%' ESCAPE '\\')
       ORDER BY measured_at DESC, id DESC`
    )
    .all(res.locals.userId, q, escaped);
  res.json(rows);
});

app.post("/api/readings", requireAuth, (req, res) => {
  const { systolic, diastolic, pulse, measured_at, note } = req.body ?? {};
  const isInt = (v: unknown) => Number.isInteger(v) && (v as number) > 0 && (v as number) < 400;
  if (!isInt(systolic) || !isInt(diastolic) || !isInt(pulse)) {
    return res.status(400).json({ error: "systolic, diastolic and pulse must be positive integers" });
  }
  const date = new Date(measured_at);
  if (typeof measured_at !== "string" || isNaN(date.getTime())) {
    return res.status(400).json({ error: "measured_at must be a valid date/time" });
  }
  if (note !== undefined && note !== null && typeof note !== "string") {
    return res.status(400).json({ error: "note must be a string" });
  }
  const info = db
    .prepare("INSERT INTO readings (user_id, systolic, diastolic, pulse, measured_at, note) VALUES (?, ?, ?, ?, ?, ?)")
    .run(res.locals.userId, systolic, diastolic, pulse, date.toISOString(), note || null);
  const reading = db.prepare("SELECT id, systolic, diastolic, pulse, measured_at, note FROM readings WHERE id = ?").get(info.lastInsertRowid);
  res.status(201).json(reading);
});

app.delete("/api/readings/:id", requireAuth, (req, res) => {
  const info = db.prepare("DELETE FROM readings WHERE id = ? AND user_id = ?").run(Number(req.params.id), res.locals.userId);
  if (info.changes === 0) return res.status(404).json({ error: "Reading not found" });
  res.status(204).end();
});

app.get("/api/hint", requireAuth, (req, res) => {
  const latest = db
    .prepare("SELECT id, systolic, diastolic, pulse, measured_at, note FROM readings WHERE user_id = ? ORDER BY measured_at DESC, id DESC LIMIT 1")
    .get(res.locals.userId) as Reading | undefined;
  res.json({ hint: latest ? classify(latest) : null, reading: latest ?? null });
});

const port = Number(process.env.PORT) || 3000;
app.listen(port, () => console.log(`BP Diary running at http://localhost:${port}`));
