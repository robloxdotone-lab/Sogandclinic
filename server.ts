import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { Request, Response } from 'express';
import dotenv from 'dotenv';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;

const ALLOWED_TREATMENTS = new Set<string>([
  'فشیال',
  'درما پیلینگ',
  'پاکسازی پوست',
]);

const JALALI_MONTHS = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
] as const;

const MOBILE_REGEX = /^09[0-9]{9}$/;
const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

function toPersianDigits(value: string | number): string {
  return String(value).replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)] ?? digit);
}

function formatIranTime(date: Date): string {
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      timeZone: 'Asia/Tehran',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

function normalizeOrigin(value: string): string | null {
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

function applyBookingCors(req: Request, res: Response): void {
  const origin = req.headers.origin;
  if (!origin) return;

  const configured = (process.env.ALLOWED_ORIGIN ?? '')
    .split(',')
    .map((item) => normalizeOrigin(item.trim()))
    .filter((item): item is string => Boolean(item));

  let isAllowed = configured.includes(origin);
  if (!isAllowed && configured.length === 0) {
    try {
      const parsed = new URL(origin);
      isAllowed =
        parsed.protocol === 'https:' && parsed.hostname.endsWith('.github.io');
    } catch {
      isAllowed = false;
    }
  }

  if (isAllowed) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }
}

async function startDevServer() {
  const app = express();
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/health', (req: Request, res: Response) => {
    applyBookingCors(req, res);
    res.status(200).json({ ok: true });
  });

  app.options('/api/bookings', (req: Request, res: Response) => {
    applyBookingCors(req, res);
    res.status(204).end();
  });

  app.post('/api/bookings', async (req: Request, res: Response) => {
    applyBookingCors(req, res);
    const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim() || '';
    const chatId = process.env.TELEGRAM_CHAT_ID?.trim() || '';

    if (!botToken || !chatId) {
      res.status(500).json({
        error:
          'متغیرهای TELEGRAM_BOT_TOKEN و TELEGRAM_CHAT_ID در تنظیمات Secrets وارد نشده‌اند.',
      });
      return;
    }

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

    const now = new Date();
    const booking = {
      id: `bk_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      treatment,
      year,
      month,
      day,
      fullName,
      mobile,
      createdAt: now.toISOString(),
    };

    const monthName = JALALI_MONTHS[month - 1] ?? '';
    const messageText = [
      '🌸 نوبت جدید ثبت شد | کلینیک تخصصی سوگند',
      '',
      `👤 نام و نام خانوادگی: ${fullName}`,
      `📱 شماره موبایل: ${mobile}`,
      `✨ خدمت: ${treatment}`,
      `📅 تاریخ شمسی: ${toPersianDigits(day)} ${monthName} ${toPersianDigits(year)}`,
      `🕒 زمان ثبت: ${formatIranTime(now)}`,
    ].join('\n');

    try {
      const tgRes = await fetch(
        `https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            text: messageText,
          }),
        }
      );

      if (!tgRes.ok) {
        res.status(502).json({
          error:
            'ارسال به تلگرام ناموفق بود. لطفاً توکن ربات، Chat ID و زدن /start در ربات را بررسی کنید.',
        });
        return;
      }
    } catch {
      res.status(502).json({ error: 'ارتباط با سرویس تلگرام برقرار نشد.' });
      return;
    }

    res.status(201).json(booking);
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
    const indexHtmlPath = path.join(distDir, 'index.html');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
    }
    app.get('*', (_req: Request, res: Response) => {
      if (fs.existsSync(indexHtmlPath)) {
        res.sendFile(indexHtmlPath);
        return;
      }
      res.status(200).json({ ok: true, endpoint: '/api/bookings' });
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

void startDevServer();
