export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateCredentials(body: unknown): Result<{ email: string; password: string }> {
  if (typeof body !== "object" || body === null) return { ok: false, error: "Invalid request body." };
  const { email, password } = body as Record<string, unknown>;
  if (typeof email !== "string" || email.length > 254 || !EMAIL_RE.test(email.trim())) {
    return { ok: false, error: "Please provide a valid email address." };
  }
  if (typeof password !== "string" || password.length < 10) {
    return { ok: false, error: "Password must be at least 10 characters long." };
  }
  // bcrypt only uses the first 72 bytes; reject longer passwords instead of silently truncating.
  if (Buffer.byteLength(password, "utf8") > 72) {
    return { ok: false, error: "Password must be at most 72 bytes long." };
  }
  return { ok: true, value: { email: email.trim().toLowerCase(), password } };
}

function intInRange(v: unknown, min: number, max: number): number | null {
  return typeof v === "number" && Number.isInteger(v) && v >= min && v <= max ? v : null;
}

// Accepts "YYYY-MM-DDTHH:MM" or "YYYY-MM-DDTHH:MM:SS" (as produced by <input type="datetime-local">).
const DT_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;

function validDateTime(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const m = DT_RE.exec(v);
  if (!m) return null;
  const [y, mo, d, h, mi, s] = m.slice(1).map((x) => (x === undefined ? 0 : Number(x)));
  const date = new Date(Date.UTC(y, mo - 1, d, h, mi, s));
  if (
    y < 1900 || y > 2100 ||
    date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d ||
    h > 23 || mi > 59 || s > 59
  ) {
    return null;
  }
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${y}-${pad(mo)}-${pad(d)}T${pad(h)}:${pad(mi)}:${pad(s)}`;
}

export interface ReadingInput {
  systolic: number;
  diastolic: number;
  pulse: number;
  measuredAt: string;
  note: string;
}

export function validateReading(body: unknown): Result<ReadingInput> {
  if (typeof body !== "object" || body === null) return { ok: false, error: "Invalid request body." };
  const b = body as Record<string, unknown>;
  const systolic = intInRange(b.systolic, 50, 300);
  if (systolic === null) return { ok: false, error: "Systolic must be an integer between 50 and 300." };
  const diastolic = intInRange(b.diastolic, 30, 200);
  if (diastolic === null) return { ok: false, error: "Diastolic must be an integer between 30 and 200." };
  const pulse = intInRange(b.pulse, 20, 250);
  if (pulse === null) return { ok: false, error: "Pulse must be an integer between 20 and 250." };
  const measuredAt = validDateTime(b.measuredAt);
  if (measuredAt === null) return { ok: false, error: "Date and time must be a valid value (YYYY-MM-DDTHH:MM)." };
  let note = "";
  if (b.note !== undefined && b.note !== null) {
    if (typeof b.note !== "string") return { ok: false, error: "Note must be text." };
    note = b.note.trim();
    if (note.length > 500) return { ok: false, error: "Note must be at most 500 characters." };
  }
  return { ok: true, value: { systolic, diastolic, pulse, measuredAt, note } };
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
