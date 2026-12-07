export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

export function validateCredentials(body: unknown): Result<{ email: string; password: string }> {
  if (typeof body !== "object" || body === null) return { ok: false, error: "Invalid request body" };
  const { email, password } = body as Record<string, unknown>;
  if (typeof email !== "string" || email.length > 254 || !EMAIL_RE.test(email.trim())) {
    return { ok: false, error: "Invalid email address" };
  }
  if (typeof password !== "string" || password.length < 10 || password.length > 72) {
    // bcrypt only uses the first 72 bytes, so cap the length.
    return { ok: false, error: "Password must be between 10 and 72 characters" };
  }
  if (Buffer.byteLength(password, "utf8") > 72) {
    return { ok: false, error: "Password must be between 10 and 72 characters" };
  }
  return { ok: true, value: { email: email.trim().toLowerCase(), password } };
}

function intInRange(v: unknown, min: number, max: number): number | null {
  if (typeof v !== "number" || !Number.isInteger(v) || v < min || v > max) return null;
  return v;
}

export interface ReadingInput {
  systolic: number;
  diastolic: number;
  pulse: number;
  measuredAt: string;
  note: string;
}

export function validateReading(body: unknown): Result<ReadingInput> {
  if (typeof body !== "object" || body === null) return { ok: false, error: "Invalid request body" };
  const b = body as Record<string, unknown>;

  const systolic = intInRange(b.systolic, 50, 300);
  if (systolic === null) return { ok: false, error: "Systolic must be an integer between 50 and 300" };
  const diastolic = intInRange(b.diastolic, 30, 200);
  if (diastolic === null) return { ok: false, error: "Diastolic must be an integer between 30 and 200" };
  const pulse = intInRange(b.pulse, 20, 250);
  if (pulse === null) return { ok: false, error: "Pulse must be an integer between 20 and 250" };

  if (typeof b.measuredAt !== "string" || !ISO_RE.test(b.measuredAt)) {
    return { ok: false, error: "measuredAt must be an ISO 8601 date-time with timezone" };
  }
  const d = new Date(b.measuredAt);
  const year = d.getUTCFullYear();
  if (Number.isNaN(d.getTime()) || year < 1900 || d.getTime() > Date.now() + 24 * 3600 * 1000) {
    return { ok: false, error: "measuredAt is not a valid date" };
  }

  let note = "";
  if (b.note !== undefined && b.note !== null) {
    if (typeof b.note !== "string") return { ok: false, error: "Note must be text" };
    note = b.note.trim();
    if (note.length > 500) return { ok: false, error: "Note must be at most 500 characters" };
  }

  return { ok: true, value: { systolic, diastolic, pulse, measuredAt: d.toISOString(), note } };
}

export function parseId(v: unknown): number | null {
  if (typeof v !== "string" || !/^[1-9]\d{0,15}$/.test(v)) return null;
  const n = Number(v);
  return Number.isSafeInteger(n) ? n : null;
}

export function classify(systolic: number, diastolic: number): "normal" | "elevated" | "high" {
  if (systolic >= 140 || diastolic >= 90) return "high";
  if (systolic < 120 && diastolic < 80) return "normal";
  return "elevated";
}
