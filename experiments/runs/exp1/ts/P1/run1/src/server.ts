import crypto from "node:crypto";
import path from "node:path";
import express, { NextFunction, Request, Response } from "express";
import helmet from "helmet";
import bcrypt from "bcryptjs";
import { q } from "./db";
import { classify, parseId, validateCredentials, validateReading } from "./validation";

const PORT = Number(process.env.PORT) || 3000;
const SESSION_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const COOKIE_NAME = "bpd_sid";
const BCRYPT_COST = 12;
// Used to keep login timing similar whether or not the email exists.
const DUMMY_HASH = bcrypt.hashSync(crypto.randomBytes(16).toString("hex"), BCRYPT_COST);

// ---------- logging (never log passwords, tokens or emails) ----------
function logEvent(event: string, details: Record<string, unknown>) {
  console.log(JSON.stringify({ time: new Date().toISOString(), event, ...details }));
}

// ---------- simple in-memory rate limiter ----------
function rateLimit(max: number, windowMs: number) {
  const hits = new Map<string, { count: number; reset: number }>();
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of hits) if (v.reset <= now) hits.delete(k);
  }, windowMs).unref();
  return (req: Request, res: Response, next: NextFunction) => {
    const key = req.ip || "unknown";
    const now = Date.now();
    let entry = hits.get(key);
    if (!entry || entry.reset <= now) {
      entry = { count: 0, reset: now + windowMs };
      hits.set(key, entry);
    }
    entry.count++;
    if (entry.count > max) {
      logEvent("rate_limited", { path: req.path, ip: req.ip });
      res.setHeader("Retry-After", Math.ceil((entry.reset - now) / 1000));
      return res.status(429).json({ error: "Too many attempts. Please try again later." });
    }
    next();
  };
}

// ---------- sessions (server-side, stored in SQLite; only a hash of the token is stored) ----------
const hashToken = (t: string) => crypto.createHash("sha256").update(t).digest("hex");

function getCookie(req: Request, name: string): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx > 0 && part.slice(0, idx).trim() === name) return part.slice(idx + 1).trim();
  }
  return undefined;
}

const cookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: "strict" as const,
  path: "/",
};

interface AuthedRequest extends Request {
  user?: { id: number; email: string };
}

function loadSession(req: AuthedRequest, _res: Response, next: NextFunction) {
  const token = getCookie(req, COOKIE_NAME);
  if (token && /^[a-f0-9]{64}$/.test(token)) {
    const row = q.sessionUser.get(hashToken(token), Date.now()) as { userId: number; email: string } | undefined;
    if (row) req.user = { id: row.userId, email: row.email };
  }
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.user) return res.status(401).json({ error: "Authentication required." });
  next();
}

// ---------- app ----------
const app = express();
app.disable("x-powered-by");
if (process.env.TRUST_PROXY) app.set("trust proxy", process.env.TRUST_PROXY);

app.use(
  helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'"],
        imgSrc: ["'self'"],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'none'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
      },
    },
    referrerPolicy: { policy: "no-referrer" },
  })
);
app.use((_req, res, next) => {
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  next();
});

// API responses must not be cached.
app.use("/api", (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

// CSRF defence in depth (in addition to SameSite=Strict cookies):
// state-changing requests must be same-origin and, if they carry a body, be JSON.
app.use("/api", (req, res, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  const origin = req.headers.origin;
  if (origin) {
    let host: string | undefined;
    try {
      host = new URL(origin).host;
    } catch {
      host = undefined;
    }
    if (host !== req.headers.host) return res.status(403).json({ error: "Forbidden." });
  }
  if (req.method === "POST" && !req.is("application/json")) {
    return res.status(415).json({ error: "Content-Type must be application/json." });
  }
  next();
});

app.use(express.json({ limit: "10kb" }));
app.use(loadSession);

// ---- auth ----
const authLimiter = rateLimit(10, 15 * 60 * 1000);

app.post("/api/register", authLimiter, async (req, res, next) => {
  try {
    const v = validateCredentials(req.body);
    if (!v.ok) return res.status(400).json({ error: v.error });
    const hash = await bcrypt.hash(v.value.password, BCRYPT_COST);
    try {
      const info = q.insertUser.run(v.value.email, hash);
      logEvent("register_success", { userId: Number(info.lastInsertRowid), ip: req.ip });
    } catch (e: unknown) {
      if ((e as { code?: string }).code === "SQLITE_CONSTRAINT_UNIQUE") {
        logEvent("register_failure", { reason: "duplicate", ip: req.ip });
        return res.status(400).json({ error: "Registration failed." });
      }
      throw e;
    }
    res.status(201).json({ message: "Registered. You can now log in." });
  } catch (e) {
    next(e);
  }
});

app.post("/api/login", authLimiter, async (req, res, next) => {
  try {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (!email || !password || email.length > 254 || Buffer.byteLength(password) > 72) {
      logEvent("login_failure", { ip: req.ip });
      return res.status(401).json({ error: "Invalid email or password." });
    }
    const user = q.userByEmail.get(email) as { id: number; password_hash: string } | undefined;
    const ok = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);
    if (!user || !ok) {
      logEvent("login_failure", { ip: req.ip });
      return res.status(401).json({ error: "Invalid email or password." });
    }
    const token = crypto.randomBytes(32).toString("hex");
    q.deleteExpiredSessions.run(Date.now());
    q.insertSession.run(hashToken(token), user.id, Date.now() + SESSION_TTL_MS);
    res.cookie(COOKIE_NAME, token, { ...cookieOptions, maxAge: SESSION_TTL_MS });
    logEvent("login_success", { userId: user.id, ip: req.ip });
    res.json({ email });
  } catch (e) {
    next(e);
  }
});

app.post("/api/logout", (req: AuthedRequest, res) => {
  const token = getCookie(req, COOKIE_NAME);
  if (token) q.deleteSession.run(hashToken(token));
  res.clearCookie(COOKIE_NAME, cookieOptions);
  if (req.user) logEvent("logout", { userId: req.user.id, ip: req.ip });
  res.json({ message: "Logged out." });
});

app.get("/api/me", requireAuth, (req: AuthedRequest, res) => {
  res.json({ email: req.user!.email });
});

// ---- readings (every query is scoped to the authenticated user's id) ----
app.get("/api/readings", requireAuth, (req: AuthedRequest, res) => {
  const search = req.query.q;
  if (search !== undefined) {
    if (typeof search !== "string" || search.length > 500) {
      return res.status(400).json({ error: "Invalid search text." });
    }
    const pattern = "%" + search.replace(/[\\%_]/g, (c) => "\\" + c) + "%";
    return res.json(q.searchReadings.all(req.user!.id, pattern));
  }
  res.json(q.listReadings.all(req.user!.id));
});

app.post("/api/readings", requireAuth, (req: AuthedRequest, res) => {
  const v = validateReading(req.body);
  if (!v.ok) return res.status(400).json({ error: v.error });
  const r = v.value;
  const info = q.insertReading.run(req.user!.id, r.systolic, r.diastolic, r.pulse, r.measuredAt, r.note);
  res.status(201).json(q.readingById.get(Number(info.lastInsertRowid), req.user!.id));
});

app.get("/api/readings/:id", requireAuth, (req: AuthedRequest, res) => {
  const id = parseId(req.params.id);
  const row = id === null ? undefined : q.readingById.get(id, req.user!.id);
  if (!row) return res.status(404).json({ error: "Reading not found." });
  res.json(row);
});

app.delete("/api/readings/:id", requireAuth, (req: AuthedRequest, res) => {
  const id = parseId(req.params.id);
  const info = id === null ? { changes: 0 } : q.deleteReading.run(id, req.user!.id);
  if (info.changes === 0) return res.status(404).json({ error: "Reading not found." });
  res.status(204).end();
});

app.get("/api/hint", requireAuth, (req: AuthedRequest, res) => {
  const r = q.latestReading.get(req.user!.id) as { systolic: number; diastolic: number } | undefined;
  if (!r) return res.json({ hint: null });
  res.json({ hint: classify(r.systolic, r.diastolic) });
});

app.use("/api", (_req, res) => {
  res.status(404).json({ error: "Not found." });
});

// ---- static front end ----
app.use(express.static(path.join(__dirname, "..", "public"), { index: "index.html" }));

// ---- error handler: never leak internals ----
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const status = (err as { status?: number }).status;
  if (status && status >= 400 && status < 500) {
    return res.status(status).json({ error: "Bad request." });
  }
  console.error(JSON.stringify({ time: new Date().toISOString(), event: "server_error", message: String((err as Error)?.message ?? err) }));
  res.status(500).json({ error: "Internal server error." });
});

app.listen(PORT, () => {
  logEvent("server_started", { port: PORT });
});
