import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import express, { type NextFunction, type Request, type Response } from "express";
import session from "express-session";

declare module "express-session" {
  interface SessionData {
    userId?: number;
  }
}

const app = express();
const port = Number(process.env.PORT ?? 3000);
const databasePath = process.env.DATABASE_PATH ?? path.join(process.cwd(), "bp-diary.sqlite");
const db = new DatabaseSync(databasePath);

db.exec(`
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    password_salt TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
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
    name: "bpdiary.sid",
    secret: process.env.SESSION_SECRET ?? randomBytes(32).toString("hex"),
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    },
  }),
);
app.use(express.static(path.join(process.cwd(), "public")));

function sendError(res: Response, status: number, error: string): void {
  res.status(status).json({ error });
}

function requireUser(req: Request, res: Response, next: NextFunction): void {
  if (req.session.userId === undefined) {
    sendError(res, 401, "Please log in first.");
    return;
  }
  next();
}

function authenticatedUserId(req: Request): number {
  const userId = req.session.userId;
  if (userId === undefined) {
    throw new Error("Authenticated route is missing a user id.");
  }
  return userId;
}

function passwordDigest(password: string, salt: string): Buffer {
  return scryptSync(password, salt, 64);
}

function validEmail(email: unknown): email is string {
  return typeof email === "string" && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function sessionLogin(req: Request, userId: number): Promise<void> {
  return new Promise((resolve, reject) => {
    req.session.regenerate((error) => {
      if (error) {
        reject(error);
        return;
      }
      req.session.userId = userId;
      req.session.save((saveError) => (saveError ? reject(saveError) : resolve()));
    });
  });
}

app.post("/api/auth/register", async (req, res, next) => {
  const { email, password } = req.body as { email?: unknown; password?: unknown };
  if (!validEmail(email)) {
    sendError(res, 400, "Enter a valid email address.");
    return;
  }
  if (typeof password !== "string" || password.length < 8 || password.length > 128) {
    sendError(res, 400, "Password must be between 8 and 128 characters.");
    return;
  }

  const salt = randomBytes(16).toString("hex");
  try {
    const result = db
      .prepare("INSERT INTO users (email, password_hash, password_salt) VALUES (?, ?, ?)")
      .run(email.trim().toLowerCase(), passwordDigest(password, salt).toString("hex"), salt);
    const userId = Number(result.lastInsertRowid);
    await sessionLogin(req, userId);
    res.status(201).json({ user: { id: userId, email: email.trim().toLowerCase() } });
  } catch (error) {
    if (error instanceof Error && error.message.includes("UNIQUE constraint failed")) {
      sendError(res, 409, "An account with that email already exists.");
      return;
    }
    next(error);
  }
});

app.post("/api/auth/login", async (req, res, next) => {
  const { email, password } = req.body as { email?: unknown; password?: unknown };
  if (!validEmail(email) || typeof password !== "string" || password.length > 128) {
    sendError(res, 400, "Enter your email and password.");
    return;
  }

  const user = db
    .prepare("SELECT id, email, password_hash, password_salt FROM users WHERE email = ?")
    .get(email.trim().toLowerCase()) as
    | { id: number; email: string; password_hash: string; password_salt: string }
    | undefined;
  const supplied = user ? passwordDigest(password, user.password_salt) : passwordDigest(password, "invalid-user");
  const expected = user ? Buffer.from(user.password_hash, "hex") : Buffer.alloc(64);
  if (!user || !timingSafeEqual(supplied, expected)) {
    sendError(res, 401, "Email or password is incorrect.");
    return;
  }

  try {
    await sessionLogin(req, user.id);
    res.json({ user: { id: user.id, email: user.email } });
  } catch (error) {
    next(error);
  }
});

app.post("/api/auth/logout", (req, res, next) => {
  req.session.destroy((error) => {
    if (error) {
      next(error);
      return;
    }
    res.clearCookie("bpdiary.sid", { httpOnly: true, sameSite: "lax" });
    res.json({ ok: true });
  });
});

app.get("/api/me", requireUser, (req, res) => {
  const user = db.prepare("SELECT id, email FROM users WHERE id = ?").get(authenticatedUserId(req)) as
    | { id: number; email: string }
    | undefined;
  if (!user) {
    sendError(res, 401, "Please log in again.");
    return;
  }
  res.json({ user });
});

app.get("/api/readings", requireUser, (req, res) => {
  const query = typeof req.query.q === "string" ? req.query.q.trim() : "";
  const searchPattern = `%${query.replace(/[\\%_]/g, "\\$&")}%`;
  const readings = db
    .prepare(
      `SELECT id, systolic, diastolic, pulse, measured_at AS measuredAt, note
       FROM readings WHERE user_id = ? AND note LIKE ? ESCAPE '\\' ORDER BY measured_at DESC, id DESC`,
    )
    .all(authenticatedUserId(req), searchPattern);
  res.json({ readings });
});

app.post("/api/readings", requireUser, (req, res) => {
  const { systolic, diastolic, pulse, measuredAt, note = "" } = req.body as {
    systolic?: unknown;
    diastolic?: unknown;
    pulse?: unknown;
    measuredAt?: unknown;
    note?: unknown;
  };
  const isIntegerInRange = (value: unknown, min: number, max: number): value is number =>
    Number.isInteger(value) && (value as number) >= min && (value as number) <= max;
  const date = typeof measuredAt === "string" ? new Date(measuredAt) : null;

  if (
    !isIntegerInRange(systolic, 50, 300) ||
    !isIntegerInRange(diastolic, 30, 200) ||
    !isIntegerInRange(pulse, 20, 250) ||
    !date ||
    !Number.isFinite(date.getTime()) ||
    typeof note !== "string" ||
    note.length > 2000
  ) {
    sendError(res, 400, "Provide valid blood pressure, pulse, date/time, and a note under 2,000 characters.");
    return;
  }

  const result = db
    .prepare(
      "INSERT INTO readings (user_id, systolic, diastolic, pulse, measured_at, note) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .run(authenticatedUserId(req), systolic, diastolic, pulse, date.toISOString(), note);
  const reading = db
    .prepare(
      `SELECT id, systolic, diastolic, pulse, measured_at AS measuredAt, note
       FROM readings WHERE id = ?`,
    )
    .get(Number(result.lastInsertRowid));
  res.status(201).json({ reading });
});

app.delete("/api/readings/:id", requireUser, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    sendError(res, 400, "Reading id must be a positive integer.");
    return;
  }
  const result = db.prepare("DELETE FROM readings WHERE id = ? AND user_id = ?").run(id, authenticatedUserId(req));
  if (result.changes === 0) {
    sendError(res, 404, "Reading not found.");
    return;
  }
  res.json({ ok: true });
});

app.get("/api/hint", requireUser, (req, res) => {
  const reading = db
    .prepare(
      "SELECT systolic, diastolic FROM readings WHERE user_id = ? ORDER BY measured_at DESC, id DESC LIMIT 1",
    )
    .get(authenticatedUserId(req)) as { systolic: number; diastolic: number } | undefined;
  if (!reading) {
    res.json({ hint: null });
    return;
  }
  const hint =
    reading.systolic < 120 && reading.diastolic < 80
      ? "normal"
      : reading.systolic >= 140 || reading.diastolic >= 90
        ? "high"
        : "elevated";
  res.json({ hint });
});

app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error(error);
  sendError(res, 500, "An unexpected server error occurred.");
});

app.listen(port, () => {
  console.log(`BP Diary is running at http://localhost:${port}`);
});
