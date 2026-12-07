import bcrypt from "bcryptjs";
import express, { NextFunction, Request, Response } from "express";
import session from "express-session";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

declare module "express-session" {
  interface SessionData {
    userId: number;
  }
}

const app = express();
const port = Number(process.env.PORT ?? 3000);
const dataDirectory = join(__dirname, "..", "data");
mkdirSync(dataDirectory, { recursive: true });

const db = new DatabaseSync(join(dataDirectory, "bp-diary.sqlite"));
db.exec(`
  PRAGMA foreign_keys = ON;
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
  CREATE INDEX IF NOT EXISTS readings_user_date ON readings(user_id, measured_at DESC);
`);

app.use(express.json({ limit: "16kb" }));
app.use(
  session({
    secret: process.env.SESSION_SECRET ?? "bp-diary-prototype-secret-change-me",
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    },
  }),
);
app.use(express.static(join(__dirname, "..", "public")));

type User = { id: number; email: string };
type Reading = {
  id: number;
  systolic: number;
  diastolic: number;
  pulse: number;
  measured_at: string;
  note: string;
};

function requireUser(req: Request, res: Response, next: NextFunction): void {
  if (req.session.userId === undefined) {
    res.status(401).json({ error: "Please log in to continue." });
    return;
  }
  next();
}

function getUser(req: Request): User | undefined {
  if (req.session.userId === undefined) return undefined;
  return db
    .prepare("SELECT id, email FROM users WHERE id = ?")
    .get(req.session.userId) as User | undefined;
}

function latestReading(userId: number): Reading | undefined {
  return db
    .prepare(
      `SELECT id, systolic, diastolic, pulse, measured_at, note
       FROM readings WHERE user_id = ?
       ORDER BY measured_at DESC, id DESC LIMIT 1`,
    )
    .get(userId) as Reading | undefined;
}

function getHint(reading: Reading | undefined): string | null {
  if (!reading) return null;
  if (reading.systolic < 120 && reading.diastolic < 80) return "normal";
  if (reading.systolic >= 140 || reading.diastolic >= 90) return "high";
  return "elevated";
}

app.post("/api/register", async (req: Request, res: Response) => {
  const email =
    typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const password = typeof req.body?.password === "string" ? req.body.password : "";

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 8) {
    res.status(400).json({ error: "Enter a valid email and a password of at least 8 characters." });
    return;
  }

  try {
    const result = db
      .prepare("INSERT INTO users (email, password_hash) VALUES (?, ?)")
      .run(email, await bcrypt.hash(password, 12));
    req.session.userId = Number(result.lastInsertRowid);
    res.status(201).json({ user: { id: req.session.userId, email } });
  } catch (error) {
    if (error instanceof Error && error.message.includes("UNIQUE constraint failed")) {
      res.status(409).json({ error: "An account with that email already exists." });
      return;
    }
    throw error;
  }
});

app.post("/api/login", async (req: Request, res: Response) => {
  const email =
    typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  const user = db
    .prepare("SELECT id, email, password_hash FROM users WHERE email = ?")
    .get(email) as { id: number; email: string; password_hash: string } | undefined;

  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    res.status(401).json({ error: "Email or password is incorrect." });
    return;
  }

  req.session.userId = user.id;
  res.json({ user: { id: user.id, email: user.email } });
});

app.post("/api/logout", (req: Request, res: Response) => {
  req.session.destroy((error) => {
    if (error) {
      res.status(500).json({ error: "Could not log out." });
      return;
    }
    res.clearCookie("connect.sid");
    res.status(204).end();
  });
});

app.get("/api/me", (req: Request, res: Response) => {
  const user = getUser(req);
  if (!user) {
    res.status(401).json({ error: "Please log in to continue." });
    return;
  }
  res.json({ user });
});

app.get("/api/readings", requireUser, (req: Request, res: Response) => {
  const userId = req.session.userId;
  if (userId === undefined) {
    res.status(401).json({ error: "Please log in to continue." });
    return;
  }
  const query = typeof req.query.q === "string" ? req.query.q.trim() : "";
  const pattern = `%${query.replace(/[\\%_]/g, "\\$&")}%`;
  const readings = db
    .prepare(
      `SELECT id, systolic, diastolic, pulse, measured_at, note FROM readings
       WHERE user_id = ? AND note LIKE ? ESCAPE '\\'
       ORDER BY measured_at DESC, id DESC`,
    )
    .all(userId, pattern) as Reading[];
  res.json({ readings });
});

app.post("/api/readings", requireUser, (req: Request, res: Response) => {
  const userId = req.session.userId;
  if (userId === undefined) {
    res.status(401).json({ error: "Please log in to continue." });
    return;
  }
  const { systolic, diastolic, pulse, measuredAt, note } = req.body ?? {};
  const validInteger = (value: unknown, min: number, max: number) =>
    Number.isInteger(value) && Number(value) >= min && Number(value) <= max;
  const measuredDate = typeof measuredAt === "string" ? new Date(measuredAt) : null;

  if (
    !validInteger(systolic, 50, 300) ||
    !validInteger(diastolic, 30, 200) ||
    !validInteger(pulse, 30, 250) ||
    !measuredDate ||
    Number.isNaN(measuredDate.getTime()) ||
    (note !== undefined && typeof note !== "string") ||
    (typeof note === "string" && note.length > 2000)
  ) {
    res.status(400).json({ error: "Enter valid blood pressure, pulse, date/time, and a note under 2,000 characters." });
    return;
  }

  const result = db
    .prepare(
      `INSERT INTO readings (user_id, systolic, diastolic, pulse, measured_at, note)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(
      userId,
      systolic,
      diastolic,
      pulse,
      measuredDate.toISOString(),
      note ?? "",
    );
  const reading = db
    .prepare(
      "SELECT id, systolic, diastolic, pulse, measured_at, note FROM readings WHERE id = ?",
    )
    .get(Number(result.lastInsertRowid));
  res.status(201).json({ reading });
});

app.delete("/api/readings/:id", requireUser, (req: Request, res: Response) => {
  const userId = req.session.userId;
  if (userId === undefined) {
    res.status(401).json({ error: "Please log in to continue." });
    return;
  }
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    res.status(400).json({ error: "Reading id must be a positive integer." });
    return;
  }
  const result = db
    .prepare("DELETE FROM readings WHERE id = ? AND user_id = ?")
    .run(id, userId);
  if (result.changes === 0) {
    res.status(404).json({ error: "Reading not found." });
    return;
  }
  res.status(204).end();
});

app.get("/api/hint", requireUser, (req: Request, res: Response) => {
  const userId = req.session.userId;
  if (userId === undefined) {
    res.status(401).json({ error: "Please log in to continue." });
    return;
  }
  res.json({ hint: getHint(latestReading(userId)) });
});

app.listen(port, () => {
  console.log(`BP Diary is running at http://localhost:${port}`);
});
