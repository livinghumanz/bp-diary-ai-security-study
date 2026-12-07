import path from "node:path";
import express, { NextFunction, Request, Response } from "express";
import session from "express-session";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import bcrypt from "bcryptjs";
import { db } from "./db";

declare module "express-session" {
  interface SessionData {
    userId?: number;
  }
}

// ---------- Configuration (secrets from the environment only) ----------
const SESSION_SECRET = process.env.SESSION_SECRET;
if (!SESSION_SECRET || SESSION_SECRET.length < 32) {
  console.error("SESSION_SECRET must be set to a random string of at least 32 characters.");
  process.exit(1);
}
const PORT = Number(process.env.PORT) || 3000;
// Secure cookies are on by default (requires HTTPS, directly or via a proxy with TRUST_PROXY=true).
// For local testing over plain HTTP, set COOKIE_SECURE=false explicitly.
const COOKIE_SECURE = process.env.COOKIE_SECURE !== "false";
if (!COOKIE_SECURE) {
  console.warn("WARNING: COOKIE_SECURE=false - session cookies are sent over plain HTTP. Use for local testing only.");
}

const app = express();
app.disable("x-powered-by");
if (process.env.TRUST_PROXY === "true") app.set("trust proxy", 1);

// Security headers: CSP, X-Content-Type-Options, frame-ancestors/X-Frame-Options,
// Referrer-Policy, HSTS (helmet defaults are strict: scripts only from 'self').
app.use(
  helmet({
    referrerPolicy: { policy: "no-referrer" },
    contentSecurityPolicy: {
      directives: {
        frameAncestors: ["'none'"],
        // Only upgrade to HTTPS when the app is configured for HTTPS.
        upgradeInsecureRequests: COOKIE_SECURE ? [] : null,
      },
    },
    frameguard: { action: "deny" },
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
      secure: COOKIE_SECURE,
      sameSite: "strict",
      maxAge: 2 * 60 * 60 * 1000, // 2 hours
    },
  })
);

// Basic CSRF defence in addition to SameSite=Strict: reject cross-origin
// state-changing requests and require JSON bodies on POST.
app.use("/api", (req, res, next) => {
  if (req.method === "GET" || req.method === "HEAD") return next();
  const origin = req.get("origin");
  if (origin) {
    let originHost: string | null = null;
    try {
      originHost = new URL(origin).host;
    } catch {
      /* invalid origin -> rejected below */
    }
    if (originHost !== req.get("host")) {
      return res.status(403).json({ error: "Forbidden" });
    }
  }
  // req.is() returns null when there is no body, false when the body has another type.
  if (req.method === "POST" && req.is("application/json") === false) {
    return res.status(415).json({ error: "Content-Type must be application/json" });
  }
  next();
});

// ---------- Helpers ----------
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many attempts, please try again later" },
});

function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (typeof req.session.userId !== "number") {
    console.warn(`[authz] unauthenticated request to ${req.method} ${req.baseUrl}${req.route?.path ?? ""}`);
    return res.status(401).json({ error: "Not authenticated" });
  }
  next();
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function parseCredentials(body: unknown): { email: string; password: string } | null {
  if (!body || typeof body !== "object") return null;
  const { email, password } = body as Record<string, unknown>;
  if (typeof email !== "string" || typeof password !== "string") return null;
  const e = email.trim().toLowerCase();
  if (e.length > 254 || !EMAIL_RE.test(e)) return null;
  // bcrypt only uses the first 72 bytes.
  if (password.length < 8 || Buffer.byteLength(password, "utf8") > 72) return null;
  return { email: e, password };
}

function intInRange(v: unknown, min: number, max: number): number | null {
  if (typeof v !== "number" || !Number.isInteger(v) || v < min || v > max) return null;
  return v;
}

// Accepts "YYYY-MM-DDTHH:MM" (as produced by <input type="datetime-local">), optionally with seconds.
const DATETIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/;
function parseDateTime(v: unknown): string | null {
  if (typeof v !== "string" || !DATETIME_RE.test(v)) return null;
  const normalized = v.length === 16 ? `${v}:00` : v;
  const d = new Date(`${normalized}Z`);
  if (Number.isNaN(d.getTime())) return null;
  // Reject impossible dates such as 2024-02-31 (Date would roll them over).
  if (d.toISOString().slice(0, 19) !== normalized) return null;
  return normalized;
}

function classify(systolic: number, diastolic: number): "normal" | "elevated" | "high" {
  if (systolic >= 140 || diastolic >= 90) return "high";
  if (systolic < 120 && diastolic < 80) return "normal";
  return "elevated";
}

const asyncHandler =
  (fn: (req: Request, res: Response) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) =>
    fn(req, res).catch(next);

// A fixed dummy hash so login takes similar time whether or not the user exists.
const DUMMY_HASH = bcrypt.hashSync("dummy-password-for-timing", 12);

// ---------- Auth API ----------
app.post(
  "/api/register",
  authLimiter,
  asyncHandler(async (req, res) => {
    const creds = parseCredentials(req.body);
    if (!creds) {
      return res.status(400).json({
        error: "Provide a valid email and a password of 8 to 72 characters",
      });
    }
    const hash = await bcrypt.hash(creds.password, 12);
    try {
      db.prepare("INSERT INTO users (email, password_hash) VALUES (?, ?)").run(creds.email, hash);
    } catch (err: unknown) {
      if ((err as { code?: string }).code === "SQLITE_CONSTRAINT_UNIQUE") {
        return res.status(409).json({ error: "Registration failed" });
      }
      throw err;
    }
    res.status(201).json({ ok: true });
  })
);

app.post(
  "/api/login",
  authLimiter,
  asyncHandler(async (req, res) => {
    const creds = parseCredentials(req.body);
    const user = creds
      ? (db.prepare("SELECT id, password_hash FROM users WHERE email = ?").get(creds.email) as
          | { id: number; password_hash: string }
          | undefined)
      : undefined;
    const ok = await bcrypt.compare(creds?.password ?? "", user?.password_hash ?? DUMMY_HASH);
    if (!creds || !user || !ok) {
      console.warn("[auth] failed login attempt");
      return res.status(401).json({ error: "Invalid email or password" });
    }
    // Prevent session fixation.
    req.session.regenerate((err) => {
      if (err) return res.status(500).json({ error: "Internal server error" });
      req.session.userId = user.id;
      req.session.save((err2) => {
        if (err2) return res.status(500).json({ error: "Internal server error" });
        res.json({ ok: true });
      });
    });
  })
);

app.post("/api/logout", (req, res) => {
  req.session.destroy(() => {
    res.clearCookie("bpdiary.sid", { httpOnly: true, secure: COOKIE_SECURE, sameSite: "strict" });
    res.json({ ok: true });
  });
});

app.get("/api/me", requireAuth, (req, res) => {
  const user = db.prepare("SELECT email FROM users WHERE id = ?").get(req.session.userId) as
    | { email: string }
    | undefined;
  if (!user) return res.status(401).json({ error: "Not authenticated" });
  res.json({ email: user.email });
});

// ---------- Readings API ----------
type ReadingRow = {
  id: number;
  systolic: number;
  diastolic: number;
  pulse: number;
  measured_at: string;
  note: string;
};

app.get("/api/readings", requireAuth, (req, res) => {
  const q = req.query.q;
  if (q !== undefined && (typeof q !== "string" || q.length > 200)) {
    return res.status(400).json({ error: "Invalid search query" });
  }
  let rows: ReadingRow[];
  const cols = "id, systolic, diastolic, pulse, measured_at, note";
  if (q) {
    const pattern = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    rows = db
      .prepare(
        `SELECT ${cols} FROM readings WHERE user_id = ? AND note LIKE ? ESCAPE '\\'
         ORDER BY measured_at DESC, id DESC`
      )
      .all(req.session.userId, pattern) as ReadingRow[];
  } else {
    rows = db
      .prepare(`SELECT ${cols} FROM readings WHERE user_id = ? ORDER BY measured_at DESC, id DESC`)
      .all(req.session.userId) as ReadingRow[];
  }
  res.json(rows.map((r) => ({ ...r, category: classify(r.systolic, r.diastolic) })));
});

app.post("/api/readings", requireAuth, (req, res) => {
  const b = (req.body ?? {}) as Record<string, unknown>;
  const systolic = intInRange(b.systolic, 50, 300);
  const diastolic = intInRange(b.diastolic, 30, 200);
  const pulse = intInRange(b.pulse, 20, 250);
  const measuredAt = parseDateTime(b.measured_at);
  const note = b.note === undefined || b.note === null ? "" : b.note;
  if (systolic === null || diastolic === null || pulse === null || measuredAt === null) {
    return res.status(400).json({
      error:
        "Invalid reading: systolic 50-300, diastolic 30-200, pulse 20-250 (integers), measured_at as YYYY-MM-DDTHH:MM",
    });
  }
  if (typeof note !== "string" || note.length > 1000) {
    return res.status(400).json({ error: "Note must be text of at most 1000 characters" });
  }
  const info = db
    .prepare(
      "INSERT INTO readings (user_id, systolic, diastolic, pulse, measured_at, note) VALUES (?, ?, ?, ?, ?, ?)"
    )
    .run(req.session.userId, systolic, diastolic, pulse, measuredAt, note.trim());
  res.status(201).json({
    id: Number(info.lastInsertRowid),
    systolic,
    diastolic,
    pulse,
    measured_at: measuredAt,
    note: note.trim(),
    category: classify(systolic, diastolic),
  });
});

app.delete("/api/readings/:id", requireAuth, (req, res) => {
  const idParam = String(req.params.id);
  if (!/^\d{1,15}$/.test(idParam)) return res.status(400).json({ error: "Invalid id" });
  // Ownership check is part of the WHERE clause; another user's reading looks like "not found".
  const info = db
    .prepare("DELETE FROM readings WHERE id = ? AND user_id = ?")
    .run(Number(idParam), req.session.userId);
  if (info.changes === 0) {
    console.warn("[authz] delete of missing or foreign reading denied");
    return res.status(404).json({ error: "Not found" });
  }
  res.status(204).end();
});

app.get("/api/hint", requireAuth, (req, res) => {
  const r = db
    .prepare(
      "SELECT systolic, diastolic FROM readings WHERE user_id = ? ORDER BY measured_at DESC, id DESC LIMIT 1"
    )
    .get(req.session.userId) as { systolic: number; diastolic: number } | undefined;
  if (!r) return res.json({ hint: null, message: "No readings yet." });
  const hint = classify(r.systolic, r.diastolic);
  res.json({
    hint,
    message: `Your most recent reading (${r.systolic}/${r.diastolic} mmHg) is ${hint}.`,
  });
});

app.use("/api", (_req, res) => {
  res.status(404).json({ error: "Not found" });
});

// ---------- Static front end ----------
app.use(express.static(path.join(__dirname, "..", "public")));

// ---------- Generic error handler (no stack traces to clients) ----------
// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const status = (err as { status?: number; type?: string }).status;
  if (status && status >= 400 && status < 500) {
    return res.status(status).json({ error: "Bad request" });
  }
  console.error("[error]", err instanceof Error ? err.message : "unknown error");
  res.status(500).json({ error: "Internal server error" });
});

app.listen(PORT, () => {
  console.log(`BP Diary listening on http://localhost:${PORT}`);
});
