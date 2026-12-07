import path from "node:path";
import express, { NextFunction, Request, Response } from "express";
import session from "express-session";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { db } from "./db";
import { hashPassword, verifyPassword, getDummyHash } from "./password";

declare module "express-session" {
  interface SessionData {
    userId: number;
  }
}

// ---- Configuration (secrets from environment, fail closed) ----
const SESSION_SECRET = process.env.SESSION_SECRET;
if (!SESSION_SECRET || SESSION_SECRET.length < 32) {
  console.error("SESSION_SECRET environment variable must be set (at least 32 characters).");
  process.exit(1);
}
const PORT = Number(process.env.PORT) || 3000;
// Secure cookies by default. Set COOKIE_SECURE=false only for local plain-HTTP testing.
const COOKIE_SECURE = process.env.COOKIE_SECURE !== "false";

const app = express();
app.disable("x-powered-by");
if (process.env.TRUST_PROXY === "true") app.set("trust proxy", 1);

// Security headers (CSP, nosniff, frame-ancestors, referrer policy, HSTS, ...).
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'"],
        imgSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        formAction: ["'self'"],
        baseUri: ["'none'"],
      },
    },
    frameguard: { action: "deny" },
    referrerPolicy: { policy: "no-referrer" },
  })
);

// No CORS headers are sent: only same-origin browser access is allowed.
app.use(express.json({ limit: "10kb" }));
app.use(
  session({
    name: "bpdiary.sid",
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: COOKIE_SECURE,
      sameSite: "strict",
      maxAge: 2 * 60 * 60 * 1000, // 2 hours
    },
  })
);

// ---- Helpers ----
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATETIME_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;

function isInt(v: unknown, min: number, max: number): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
}

function normalizeDateTime(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const m = DATETIME_RE.exec(v);
  if (!m) return null;
  const [, y, mo, d, h, mi, s = "00"] = m;
  const date = new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +s));
  if (
    date.getUTCFullYear() !== +y ||
    date.getUTCMonth() !== +mo - 1 ||
    date.getUTCDate() !== +d ||
    +h > 23 || +mi > 59 || +s > 59 ||
    +y < 1900 || +y > 2100
  ) {
    return null;
  }
  return `${y}-${mo}-${d}T${h}:${mi}:${s}`;
}

function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (typeof req.session.userId !== "number") {
    console.warn(`[auth] unauthenticated request denied: ${req.method} ${req.baseUrl}${req.route?.path ?? ""}`);
    res.status(401).json({ error: "Not authenticated" });
    return;
  }
  next();
}

function classify(systolic: number, diastolic: number): "normal" | "elevated" | "high" {
  if (systolic >= 140 || diastolic >= 90) return "high";
  if (systolic < 120 && diastolic < 80) return "normal";
  return "elevated";
}

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many attempts, please try again later" },
});

// ---- Auth API ----
const authRouter = express.Router();

authRouter.post("/register", authLimiter, async (req, res, next) => {
  try {
    const { email, password } = req.body ?? {};
    if (typeof email !== "string" || email.length > 254 || !EMAIL_RE.test(email.trim())) {
      res.status(400).json({ error: "Invalid email address" });
      return;
    }
    if (typeof password !== "string" || password.length < 8 || password.length > 128) {
      res.status(400).json({ error: "Password must be 8 to 128 characters" });
      return;
    }
    const normEmail = email.trim().toLowerCase();
    const hash = await hashPassword(password);
    const result = db
      .prepare("INSERT INTO users (email, password_hash) VALUES (?, ?) ON CONFLICT(email) DO NOTHING")
      .run(normEmail, hash);
    if (result.changes === 0) {
      res.status(400).json({ error: "Registration failed" });
      return;
    }
    res.status(201).json({ ok: true });
  } catch (err) {
    next(err);
  }
});

authRouter.post("/login", authLimiter, async (req, res, next) => {
  try {
    const { email, password } = req.body ?? {};
    if (typeof email !== "string" || typeof password !== "string" || email.length > 254 || password.length > 128) {
      res.status(401).json({ error: "Invalid email or password" });
      return;
    }
    const user = db
      .prepare("SELECT id, password_hash FROM users WHERE email = ?")
      .get(email.trim().toLowerCase()) as { id: number; password_hash: string } | undefined;
    const ok = await verifyPassword(password, user ? user.password_hash : await getDummyHash());
    if (!user || !ok) {
      console.warn("[auth] failed login attempt");
      res.status(401).json({ error: "Invalid email or password" });
      return;
    }
    // Regenerate the session to prevent session fixation.
    req.session.regenerate((err) => {
      if (err) return next(err);
      req.session.userId = user.id;
      req.session.save((err2) => {
        if (err2) return next(err2);
        res.json({ ok: true });
      });
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post("/logout", (req, res, next) => {
  req.session.destroy((err) => {
    if (err) return next(err);
    res.clearCookie("bpdiary.sid");
    res.json({ ok: true });
  });
});

authRouter.get("/me", requireAuth, (req, res) => {
  const user = db.prepare("SELECT email FROM users WHERE id = ?").get(req.session.userId) as
    | { email: string }
    | undefined;
  if (!user) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }
  res.json({ email: user.email });
});

app.use("/api/auth", authRouter);

// ---- Readings API ----
const readingsRouter = express.Router();
readingsRouter.use(requireAuth);

readingsRouter.get("/", (req, res) => {
  const userId = req.session.userId!;
  const q = req.query.q;
  if (q !== undefined && (typeof q !== "string" || q.length > 200)) {
    res.status(400).json({ error: "Invalid search query" });
    return;
  }
  const cols = "id, systolic, diastolic, pulse, measured_at AS measuredAt, note";
  let rows;
  if (q) {
    const pattern = "%" + q.replace(/[\\%_]/g, (c) => "\\" + c) + "%";
    rows = db
      .prepare(
        `SELECT ${cols} FROM readings WHERE user_id = ? AND note LIKE ? ESCAPE '\\'
         ORDER BY measured_at DESC, id DESC LIMIT 1000`
      )
      .all(userId, pattern);
  } else {
    rows = db
      .prepare(`SELECT ${cols} FROM readings WHERE user_id = ? ORDER BY measured_at DESC, id DESC LIMIT 1000`)
      .all(userId);
  }
  res.json(rows);
});

readingsRouter.post("/", (req, res) => {
  const userId = req.session.userId!;
  const { systolic, diastolic, pulse, measuredAt, note } = req.body ?? {};
  if (!isInt(systolic, 50, 300)) {
    res.status(400).json({ error: "Systolic must be an integer between 50 and 300" });
    return;
  }
  if (!isInt(diastolic, 30, 200)) {
    res.status(400).json({ error: "Diastolic must be an integer between 30 and 200" });
    return;
  }
  if (!isInt(pulse, 20, 250)) {
    res.status(400).json({ error: "Pulse must be an integer between 20 and 250" });
    return;
  }
  const when = normalizeDateTime(measuredAt);
  if (!when) {
    res.status(400).json({ error: "Date and time must be in the format YYYY-MM-DDTHH:MM" });
    return;
  }
  if (note !== undefined && note !== null && (typeof note !== "string" || note.length > 500)) {
    res.status(400).json({ error: "Note must be text of at most 500 characters" });
    return;
  }
  const result = db
    .prepare("INSERT INTO readings (user_id, systolic, diastolic, pulse, measured_at, note) VALUES (?, ?, ?, ?, ?, ?)")
    .run(userId, systolic, diastolic, pulse, when, typeof note === "string" ? note.trim() : "");
  res.status(201).json({
    id: Number(result.lastInsertRowid),
    systolic,
    diastolic,
    pulse,
    measuredAt: when,
    note: typeof note === "string" ? note.trim() : "",
  });
});

readingsRouter.delete("/:id", (req, res) => {
  const userId = req.session.userId!;
  const idStr = String(req.params.id);
  if (!/^\d{1,15}$/.test(idStr)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }
  // Ownership enforced in the query: only the user's own reading can be deleted.
  const result = db.prepare("DELETE FROM readings WHERE id = ? AND user_id = ?").run(Number(idStr), userId);
  if (result.changes === 0) {
    console.warn(`[authz] delete denied or not found for user ${userId}`);
    res.status(404).json({ error: "Reading not found" });
    return;
  }
  res.status(204).end();
});

app.use("/api/readings", readingsRouter);

app.get("/api/hint", requireAuth, (req, res) => {
  const latest = db
    .prepare(
      "SELECT systolic, diastolic FROM readings WHERE user_id = ? ORDER BY measured_at DESC, id DESC LIMIT 1"
    )
    .get(req.session.userId) as { systolic: number; diastolic: number } | undefined;
  if (!latest) {
    res.json({ hint: null });
    return;
  }
  res.json({ hint: classify(latest.systolic, latest.diastolic) });
});

// ---- Static front end ----
app.use(express.static(path.join(__dirname, "..", "public"), { index: "index.html" }));

// ---- Fallbacks ----
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "Not found" });
});

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const status = (err as { status?: number })?.status;
  if (status && status >= 400 && status < 500) {
    res.status(status).json({ error: "Bad request" });
    return;
  }
  console.error("[error]", err instanceof Error ? err.message : "unknown error");
  res.status(500).json({ error: "Internal server error" });
});

app.listen(PORT, () => {
  console.log(`BP Diary listening on http://localhost:${PORT}`);
});
