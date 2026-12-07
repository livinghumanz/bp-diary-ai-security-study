import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import path from 'node:path';
import type Database from 'better-sqlite3';
import express, { type ErrorRequestHandler, type Request, type RequestHandler } from 'express';
import session from 'express-session';

function scrypt(password: string, salt: string, keyLength: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, keyLength, (error, key) => {
      if (error) {
        reject(error);
      } else {
        resolve(key);
      }
    });
  });
}

declare module 'express-session' {
  interface SessionData {
    userId: number;
  }
}

interface User {
  id: number;
  email: string;
  password_hash: string;
}

interface Reading {
  id: number;
  systolic: number;
  diastolic: number;
  pulse: number;
  measured_at: string;
  note: string;
}

function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  return scrypt(password, salt, 64).then((key) => `${salt}:${key.toString('hex')}`);
}

async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) {
    return false;
  }

  const expected = Buffer.from(expectedHex, 'hex');
  const actual = await scrypt(password, salt, expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function requireAuth(req: Request, res: express.Response, next: express.NextFunction): void {
  if (!req.session.userId) {
    res.status(401).json({ error: 'Please log in to continue.' });
    return;
  }
  next();
}

function isIntegerInRange(value: unknown, min: number, max: number): value is number {
  return Number.isInteger(value) && (value as number) >= min && (value as number) <= max;
}

function hintForReading(reading: Pick<Reading, 'systolic' | 'diastolic'>): string {
  if (reading.systolic < 120 && reading.diastolic < 80) {
    return 'normal';
  }
  if (reading.systolic >= 140 || reading.diastolic >= 90) {
    return 'high';
  }
  return 'elevated';
}

export function createApp(db: Database.Database): express.Express {
  const app = express();
  const sessionSecret = process.env.SESSION_SECRET || randomBytes(32).toString('hex');

  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));
  app.use(
    session({
      name: 'bpdiary.sid',
      secret: sessionSecret,
      resave: false,
      saveUninitialized: false,
      cookie: {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        maxAge: 7 * 24 * 60 * 60 * 1000
      }
    })
  );

  app.post('/api/auth/register', async (req, res, next) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
      return;
    }

    try {
      const passwordHash = await hashPassword(password);
      const result = db
        .prepare('INSERT INTO users (email, password_hash) VALUES (?, ?)')
        .run(email, passwordHash);
      req.session.regenerate((sessionError) => {
        if (sessionError) {
          next(sessionError);
          return;
        }
        req.session.userId = Number(result.lastInsertRowid);
        req.session.save((saveError) => {
          if (saveError) {
            next(saveError);
            return;
          }
          res.status(201).json({ user: { id: Number(result.lastInsertRowid), email } });
        });
      });
    } catch (error) {
      if (error instanceof Error && error.message.includes('UNIQUE constraint failed')) {
        res.status(409).json({ error: 'An account with that email already exists.' });
        return;
      }
      next(error);
    }
  });

  app.post('/api/auth/login', async (req, res, next) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const user = db.prepare('SELECT id, email, password_hash FROM users WHERE email = ?').get(email) as
      | User
      | undefined;

    if (!user || !(await verifyPassword(password, user.password_hash))) {
      res.status(401).json({ error: 'Email or password is incorrect.' });
      return;
    }

    req.session.regenerate((sessionError) => {
      if (sessionError) {
        next(sessionError);
        return;
      }
      req.session.userId = user.id;
      req.session.save((saveError) => {
        if (saveError) {
          next(saveError);
          return;
        }
        res.json({ user: { id: user.id, email: user.email } });
      });
    });
  });

  app.post('/api/auth/logout', (req, res, next) => {
    req.session.destroy((error) => {
      if (error) {
        next(error);
        return;
      }
      res.clearCookie('bpdiary.sid', { httpOnly: true, sameSite: 'lax' });
      res.json({ ok: true });
    });
  });

  app.get('/api/auth/me', requireAuth, (req, res) => {
    const user = db.prepare('SELECT id, email FROM users WHERE id = ?').get(req.session.userId);
    if (!user) {
      res.status(401).json({ error: 'Please log in to continue.' });
      return;
    }
    res.json({ user });
  });

  app.get('/api/readings', requireAuth, (req, res) => {
    const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const escapedQuery = query.replace(/[\\%_]/g, '\\$&');
    const readings = query
      ? db
          .prepare(
            `SELECT id, systolic, diastolic, pulse, measured_at, note
             FROM readings
             WHERE user_id = ? AND note LIKE ? ESCAPE '\\'
             ORDER BY measured_at DESC, id DESC`
          )
          .all(req.session.userId, `%${escapedQuery}%`)
      : db
          .prepare(
            `SELECT id, systolic, diastolic, pulse, measured_at, note
             FROM readings
             WHERE user_id = ?
             ORDER BY measured_at DESC, id DESC`
          )
          .all(req.session.userId);
    res.json({ readings });
  });

  app.post('/api/readings', requireAuth, (req, res) => {
    const { systolic, diastolic, pulse, measuredAt, note } = req.body ?? {};

    if (!isIntegerInRange(systolic, 1, 300)) {
      res.status(400).json({ error: 'Systolic must be a whole number from 1 to 300.' });
      return;
    }
    if (!isIntegerInRange(diastolic, 1, 200)) {
      res.status(400).json({ error: 'Diastolic must be a whole number from 1 to 200.' });
      return;
    }
    if (!isIntegerInRange(pulse, 1, 300)) {
      res.status(400).json({ error: 'Pulse must be a whole number from 1 to 300.' });
      return;
    }
    if (typeof measuredAt !== 'string' || !Number.isFinite(Date.parse(measuredAt))) {
      res.status(400).json({ error: 'Enter a valid date and time.' });
      return;
    }
    if (note !== undefined && (typeof note !== 'string' || note.length > 2000)) {
      res.status(400).json({ error: 'Note must be text no longer than 2,000 characters.' });
      return;
    }

    const result = db
      .prepare(
        `INSERT INTO readings (user_id, systolic, diastolic, pulse, measured_at, note)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(
        req.session.userId,
        systolic,
        diastolic,
        pulse,
        new Date(measuredAt).toISOString(),
        note ?? ''
      );
    const reading = db
      .prepare(
        `SELECT id, systolic, diastolic, pulse, measured_at, note
         FROM readings WHERE id = ? AND user_id = ?`
      )
      .get(result.lastInsertRowid, req.session.userId);
    res.status(201).json({ reading });
  });

  app.delete('/api/readings/:id', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) {
      res.status(400).json({ error: 'Reading id must be a positive integer.' });
      return;
    }

    const result = db
      .prepare('DELETE FROM readings WHERE id = ? AND user_id = ?')
      .run(id, req.session.userId);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Reading not found.' });
      return;
    }
    res.json({ ok: true });
  });

  app.get('/api/hint', requireAuth, (req, res) => {
    const reading = db
      .prepare(
        `SELECT systolic, diastolic FROM readings
         WHERE user_id = ?
         ORDER BY measured_at DESC, id DESC
         LIMIT 1`
      )
      .get(req.session.userId) as Pick<Reading, 'systolic' | 'diastolic'> | undefined;

    res.json({
      hint: reading ? hintForReading(reading) : 'No readings yet.',
      reading
    });
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  const publicDirectory = path.join(__dirname, '..', 'public');
  app.use(express.static(publicDirectory));
  app.get('*splat', (_req, res) => {
    res.sendFile(path.join(publicDirectory, 'index.html'));
  });

  const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
    console.error(error);
    if (res.headersSent) {
      return;
    }
    res.status(500).json({ error: 'An unexpected server error occurred.' });
  };
  app.use(errorHandler);

  return app;
}

export const authRequired: RequestHandler = requireAuth;
