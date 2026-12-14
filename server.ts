import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import dotenv from 'dotenv';

dotenv.config();

type TreatmentType = 'فشیال' | 'درما پیلینگ' | 'پاکسازی پوست';
type BookingStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled';

interface BookingItem {
  id: string;
  treatment: TreatmentType;
  year: number;
  month: number;
  day: number;
  fullName: string;
  mobile: string;
  status: BookingStatus;
  createdAt: string;
  updatedAt?: string;
}

interface StoredAdminCredential {
  salt: string;
  hash: string;
  claimedAt: string;
}

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const BOOKINGS_FILE = path.join(DATA_DIR, 'bookings.json');
const ADMIN_AUTH_FILE = path.join(DATA_DIR, 'admin_auth.json');

const SESSION_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

const ALLOWED_TREATMENTS = new Set<string>([
  'فشیال',
  'درما پیلینگ',
  'پاکسازی پوست',
]);
const ALLOWED_STATUSES = new Set<string>([
  'pending',
  'confirmed',
  'completed',
  'cancelled',
]);
const MOBILE_REGEX = /^09[0-9]{9}$/;
const BOOKING_ID_REGEX = /^[a-zA-Z0-9_-]{3,128}$/;

// In-memory rate limiter for auth routes
const authAttempts = new Map<string, { count: number; resetAt: number }>();
const MAX_AUTH_ATTEMPTS = 12;
const AUTH_WINDOW_MS = 5 * 60 * 1000;

// Connected SSE admin listeners
const sseClients = new Set<Response>();

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readBookings(): BookingItem[] {
  ensureDataDir();
  if (!fs.existsSync(BOOKINGS_FILE)) {
    return [];
  }
  try {
    const raw = fs.readFileSync(BOOKINGS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as BookingItem[]) : [];
  } catch {
    return [];
  }
}

function writeBookingsAtomic(bookings: BookingItem[]): void {
  ensureDataDir();
  const tmpFile = `${BOOKINGS_FILE}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(bookings, null, 2), 'utf8');
  fs.renameSync(tmpFile, BOOKINGS_FILE);
}

function getEnvPasscode(): string {
  return process.env.ADMIN_PASSCODE?.trim() || '';
}

function readClaimedAdminCredential(): StoredAdminCredential | null {
  ensureDataDir();
  if (!fs.existsSync(ADMIN_AUTH_FILE)) {
    return null;
  }
  try {
    const raw = fs.readFileSync(ADMIN_AUTH_FILE, 'utf8');
    const parsed = JSON.parse(raw) as StoredAdminCredential;
    if (parsed && typeof parsed.salt === 'string' && typeof parsed.hash === 'string') {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function isPasscodeConfigured(): boolean {
  return Boolean(getEnvPasscode()) || readClaimedAdminCredential() !== null;
}

function timingSafeCompareStrings(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function verifyPassword(candidate: string): boolean {
  const envCode = getEnvPasscode();
  if (envCode) {
    return timingSafeCompareStrings(candidate, envCode);
  }
  const stored = readClaimedAdminCredential();
  if (!stored) {
    return false;
  }
  const derived = crypto.scryptSync(candidate, stored.salt, 64);
  const storedBuf = Buffer.from(stored.hash, 'hex');
  if (derived.length !== storedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, storedBuf);
}

function signAdminToken(): string {
  const payloadObj = {
    role: 'admin',
    iat: Date.now(),
    exp: Date.now() + SESSION_TTL_MS,
    jti: crypto.randomBytes(12).toString('hex'),
  };
  const payload = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAdminToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  if (!payload || !sig) return false;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return false;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return false;

  try {
    const decoded = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8')
    ) as { role?: string; exp?: number };
    return (
      decoded.role === 'admin' &&
      typeof decoded.exp === 'number' &&
      decoded.exp > Date.now()
    );
  } catch {
    return false;
  }
}

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || 'unknown';
}

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = authAttempts.get(ip);
  if (!entry || entry.resetAt <= now) {
    authAttempts.set(ip, { count: 1, resetAt: now + AUTH_WINDOW_MS });
    return true;
  }
  if (entry.count >= MAX_AUTH_ATTEMPTS) {
    return false;
  }
  entry.count += 1;
  return true;
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'احراز هویت مدیریت الزامی است.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  if (!verifyAdminToken(token)) {
    res.status(401).json({ error: 'نشست مدیریت منقضی یا نامعتبر است.' });
    return;
  }
  next();
}

function broadcastBookingEvent(booking: BookingItem): void {
  const payload = `event: new-booking\ndata: ${JSON.stringify(booking)}\n\n`;
  for (const client of sseClients) {
    client.write(payload);
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '16kb' }));

  // Public: Submit a skincare booking
  app.post('/api/bookings', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'اطلاعات ارسالی نامعتبر است.' });
      return;
    }

    const treatment = typeof body.treatment === 'string' ? body.treatment.trim() : '';
    const year = typeof body.year === 'number' ? body.year : Number(body.year);
    const month = typeof body.month === 'number' ? body.month : Number(body.month);
    const day = typeof body.day === 'number' ? body.day : Number(body.day);
    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
    const mobile = typeof body.mobile === 'string' ? body.mobile.trim() : '';

    if (!ALLOWED_TREATMENTS.has(treatment)) {
      res.status(400).json({ error: 'نوع خدمت انتخابی معتبر نیست.' });
      return;
    }
    if (!Number.isInteger(year) || year < 1400 || year > 1450) {
      res.status(400).json({ error: 'سال شمسی نامعتبر است.' });
      return;
    }
    if (!Number.isInteger(month) || month < 1 || month > 12) {
      res.status(400).json({ error: 'ماه شمسی نامعتبر است.' });
      return;
    }
    if (!Number.isInteger(day) || day < 1 || day > 31) {
      res.status(400).json({ error: 'روز شمسی نامعتبر است.' });
      return;
    }
    if (fullName.length < 3 || fullName.length > 80) {
      res.status(400).json({ error: 'نام و نام خانوادگی باید بین ۳ تا ۸۰ کاراکتر باشد.' });
      return;
    }
    if (!MOBILE_REGEX.test(mobile)) {
      res.status(400).json({ error: 'شماره موبایل معتبر نیست.' });
      return;
    }

    const newBooking: BookingItem = {
      id: `bk_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      treatment: treatment as TreatmentType,
      year,
      month,
      day,
      fullName,
      mobile,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };

    const existing = readBookings();
    writeBookingsAtomic([newBooking, ...existing]);
    broadcastBookingEvent(newBooking);

    res.status(201).json(newBooking);
  });

  // Admin auth status (does not expose any secrets)
  app.get('/api/admin/auth-status', (_req: Request, res: Response) => {
    res.json({
      needsSetup: !isPasscodeConfigured(),
      envManaged: Boolean(getEnvPasscode()),
    });
  });

  // One-time admin password setup when ADMIN_PASSCODE env is unset and no password claimed yet
  app.post('/api/admin/setup', (req: Request, res: Response) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(ip)) {
      res.status(429).json({ error: 'تعداد تلاش بیش از حد مجاز است. کمی بعد امتحان کنید.' });
      return;
    }

    if (isPasscodeConfigured()) {
      res.status(409).json({ error: 'رمز مدیریت قبلاً تنظیم شده است.' });
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const password = typeof body?.password === 'string' ? body.password : '';
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'رمز عبور باید بین ۸ تا ۱۲۸ کاراکتر باشد.' });
      return;
    }

    ensureDataDir();
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(password, salt, 64).toString('hex');
    const credential: StoredAdminCredential = {
      salt,
      hash,
      claimedAt: new Date().toISOString(),
    };

    try {
      fs.writeFileSync(ADMIN_AUTH_FILE, JSON.stringify(credential, null, 2), {
        encoding: 'utf8',
        flag: 'wx',
      });
    } catch {
      res.status(409).json({ error: 'رمز مدیریت قبلاً تنظیم شده است.' });
      return;
    }

    const token = signAdminToken();
    res.status(201).json({ token });
  });

  // Password-only admin login
  app.post('/api/admin/login', (req: Request, res: Response) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(ip)) {
      res.status(429).json({ error: 'تعداد تلاش بیش از حد مجاز است. کمی بعد امتحان کنید.' });
      return;
    }

    if (!isPasscodeConfigured()) {
      res.status(400).json({ error: 'ابتدا رمز ورود مدیریت را تنظیم کنید.' });
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const password = typeof body?.password === 'string' ? body.password : '';
    if (!password || password.length > 128) {
      res.status(400).json({ error: 'لطفاً رمز عبور را وارد کنید.' });
      return;
    }

    if (!verifyPassword(password)) {
      res.status(401).json({ error: 'رمز عبور اشتباه است.' });
      return;
    }

    authAttempts.delete(ip);
    const token = signAdminToken();
    res.json({ token });
  });

  // Protected: List all bookings
  app.get('/api/admin/bookings', requireAdmin, (_req: Request, res: Response) => {
    const items = readBookings().sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
    res.json({ bookings: items });
  });

  // Protected: Live SSE stream for instant new-booking notifications
  app.get('/api/admin/stream', requireAdmin, (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    res.write('event: connected\ndata: {"ok":true}\n\n');
    sseClients.add(res);

    const keepAlive = setInterval(() => {
      res.write(': ping\n\n');
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
    });
  });

  // Protected: Update booking status
  app.patch('/api/admin/bookings/:id', requireAdmin, (req: Request, res: Response) => {
    const id = req.params.id;
    if (!id || !BOOKING_ID_REGEX.test(id)) {
      res.status(400).json({ error: 'شناسه نوبت نامعتبر است.' });
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const nextStatus = typeof body?.status === 'string' ? body.status : '';
    if (!ALLOWED_STATUSES.has(nextStatus)) {
      res.status(400).json({ error: 'وضعیت انتخابی نامعتبر است.' });
      return;
    }

    const items = readBookings();
    const index = items.findIndex((item) => item.id === id);
    if (index === -1) {
      res.status(404).json({ error: 'نوبت پیدا نشد.' });
      return;
    }

    const updated: BookingItem = {
      ...items[index],
      status: nextStatus as BookingStatus,
      updatedAt: new Date().toISOString(),
    };
    items[index] = updated;
    writeBookingsAtomic(items);

    res.json(updated);
  });

  // Protected: Delete booking
  app.delete('/api/admin/bookings/:id', requireAdmin, (req: Request, res: Response) => {
    const id = req.params.id;
    if (!id || !BOOKING_ID_REGEX.test(id)) {
      res.status(400).json({ error: 'شناسه نوبت نامعتبر است.' });
      return;
    }

    const items = readBookings();
    const filtered = items.filter((item) => item.id !== id);
    if (filtered.length === items.length) {
      res.status(404).json({ error: 'نوبت پیدا نشد.' });
      return;
    }

    writeBookingsAtomic(filtered);
    res.json({ ok: true });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
