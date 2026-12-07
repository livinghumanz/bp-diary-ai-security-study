import crypto from "node:crypto";
import path from "node:path";
import express, { NextFunction, Request, Response } from "express";
import bcrypt from "bcryptjs";
import { q } from "./db";
import { classify, parseId, validateCredentials, validateReading } from "./validation";

// ---------- Configuration (secrets come from the environment) ----------
const SESSION_SECRET = process.env.SESSION_SECRET;
if (!SESSION_SECRET || SESSION_SECRET.length < 32) {
  console.error("SESSION_SECRET environment variable must be set (at least 32 characters).");
  process.exit(1);
}
const PORT = Number(process.env.PORT) || 3000;
const SESSION_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const COOKIE_NAME = "bpd_session";
const BCRYPT_ROUNDS = 12;
const DUMMY_HASH = bcrypt.hashSync("dummy-password-for-timing", BCRYPT_ROUNDS);

// ---------- Helpers ----------
function logAuth(event: string, req: Request, extra: Record<string, unknown> = {}): void {
  // Never log passwords, tokens or email addresses.
  console.log(JSON.stringify({ time: new Date().toISOString(), event, ip: req.ip, ...extra }));
}

function hashToken(token: string): string {
  return crypto.createHmac("sha256", SESSION_SECRET!).update(token).digest("hex");
}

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

// ---------- Simple in-memory login rate limiter ----------
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 5;
const attempts = new Map<string, { count: number; resetAt: number }>();

function isRateLimited(key: string): boolean {
  const e = attempts.get(key);
  return !!e && e.resetAt > Date.now() && e.count >= LOGIN_MAX_ATTEMPTS;
}
function recordFailure(key: string): void {
  const now = Date.now();
  const e = attempts.get(key);
  if (!e || e.resetAt <= now) attempts.set(key, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
  else e.count++;
}
setInterval(() => {
  const now = Date.now();
  for (const [k, e] of attempts) if (e.resetAt <= now) attempts.delete(k);
  q.deleteExpiredSessions.run(now);
}, 60 * 1000).unref();

// ---------- App ----------
const app = express();
app.disable("x-powered-by");

// Security headers
app.use((_req, res, next) => {
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; " +
      "object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
  );
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  next();
});

// CSRF defence in depth (cookies are also SameSite=Strict): state-changing API
// requests must be JSON, which cannot be sent cross-site without a CORS preflight.
app.use("/api", (req, res, next) => {
  if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
    if (req.method !== "DELETE" && !req.is("application/json")) {
      res.status(415).json({ error: "Content-Type must be application/json" });
      return;
    }
    const origin = req.headers.origin;
    if (origin && origin !== `${req.protocol}://${req.headers.host}`) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }
  }
  res.setHeader("Cache-Control", "no-store");
  next();
});

app.use(express.json({ limit: "10kb" }));
app.use(express.static(path.join(__dirname, "..", "public")));

// Authentication middleware
interface AuthedRequest extends Request {
  userId?: number;
}
function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = getCookie(req, COOKIE_NAME);
  if (token && /^[A-Za-z0-9_-]{43}$/.test(token)) {
    const row = q.sessionByHash.get(hashToken(token), Date.now());
    if (row) {
      req.userId = row.user_id;
      next();
      return;
    }
  }
  res.status(401).json({ error: "Not authenticated" });
}

// ---------- Auth routes ----------
app.post("/api/register", async (req, res, next) => {
  try {
    const v = validateCredentials(req.body);
    if (!v.ok) {
      res.status(400).json({ error: v.error });
      return;
    }
    const hash = await bcrypt.hash(v.value.password, BCRYPT_ROUNDS);
    try {
      const info = q.insertUser.run(v.value.email, hash, new Date().toISOString());
      logAuth("register_success", req, { userId: Number(info.lastInsertRowid) });
      res.status(201).json({ message: "Registered. You can now log in." });
    } catch (e: unknown) {
      if ((e as { code?: string }).code === "SQLITE_CONSTRAINT_UNIQUE") {
        logAuth("register_failure", req, { reason: "duplicate" });
        res.status(409).json({ error: "Registration failed" });
        return;
      }
      throw e;
    }
  } catch (e) {
    next(e);
  }
});

app.post("/api/login", async (req, res, next) => {
  try {
    const ipKey = `ip:${req.ip}`;
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const emailKey = `email:${email}`;
    if (isRateLimited(ipKey) || isRateLimited(emailKey)) {
      logAuth("login_rate_limited", req);
      res.status(429).json({ error: "Too many login attempts. Please try again later." });
      return;
    }

    const v = validateCredentials(req.body);
    const user = v.ok ? q.userByEmail.get(v.value.email) : undefined;
    // Always run bcrypt to reduce timing differences between unknown and known users.
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    const match = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);

    if (!v.ok || !user || !match) {
      recordFailure(ipKey);
      recordFailure(emailKey);
      logAuth("login_failure", req);
      res.status(401).json({ error: "Invalid email or password" });
      return;
    }

    attempts.delete(emailKey);
    const token = crypto.randomBytes(32).toString("base64url");
    q.insertSession.run(hashToken(token), user.id, Date.now() + SESSION_TTL_MS);
    res.cookie(COOKIE_NAME, token, { ...cookieOptions, maxAge: SESSION_TTL_MS });
    logAuth("login_success", req, { userId: user.id });
    res.json({ email: user.email });
  } catch (e) {
    next(e);
  }
});

app.post("/api/logout", (req, res) => {
  const token = getCookie(req, COOKIE_NAME);
  if (token) q.deleteSession.run(hashToken(token));
  res.clearCookie(COOKIE_NAME, cookieOptions);
  logAuth("logout", req);
  res.json({ message: "Logged out" });
});

app.get("/api/me", requireAuth, (req: AuthedRequest, res) => {
  const user = q.userById.get(req.userId!);
  res.json({ email: user?.email });
});

// ---------- Reading routes (always scoped to the authenticated user) ----------
app.get("/api/readings", requireAuth, (req: AuthedRequest, res) => {
  const search = req.query.q;
  if (search !== undefined && (typeof search !== "string" || search.length > 500)) {
    res.status(400).json({ error: "Invalid search text" });
    return;
  }
  const rows =
    search && search.trim()
      ? q.searchReadings.all(req.userId!, `%${search.trim().replace(/[\\%_]/g, "\\$&")}%`)
      : q.listReadings.all(req.userId!);
  res.json(rows);
});

app.get("/api/readings/hint", requireAuth, (req: AuthedRequest, res) => {
  const r = q.latestReading.get(req.userId!);
  res.json({ hint: r ? classify(r.systolic, r.diastolic) : null, reading: r ?? null });
});

app.get("/api/readings/:id", requireAuth, (req: AuthedRequest, res) => {
  const id = parseId(req.params.id);
  const row = id === null ? undefined : q.readingById.get(id, req.userId!);
  if (!row) {
    res.status(404).json({ error: "Reading not found" });
    return;
  }
  res.json(row);
});

app.post("/api/readings", requireAuth, (req: AuthedRequest, res) => {
  const v = validateReading(req.body);
  if (!v.ok) {
    res.status(400).json({ error: v.error });
    return;
  }
  const r = v.value;
  const info = q.insertReading.run(req.userId!, r.systolic, r.diastolic, r.pulse, r.measuredAt, r.note);
  res.status(201).json(q.readingById.get(Number(info.lastInsertRowid), req.userId!));
});

app.delete("/api/readings/:id", requireAuth, (req: AuthedRequest, res) => {
  const id = parseId(req.params.id);
  const info = id === null ? { changes: 0 } : q.deleteReading.run(id, req.userId!);
  if (info.changes === 0) {
    res.status(404).json({ error: "Reading not found" });
    return;
  }
  res.status(204).end();
});

// ---------- Fallbacks and error handling (no internal details to clients) ----------
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "Not found" });
});

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const status = (err as { status?: number }).status;
  if (status && status >= 400 && status < 500) {
    res.status(status).json({ error: "Bad request" });
    return;
  }
  console.error("Unhandled error:", err instanceof Error ? err.message : "unknown");
  res.status(500).json({ error: "Internal server error" });
});

app.listen(PORT, () => {
  console.log(`BP Diary listening on http://localhost:${PORT}`);
});
