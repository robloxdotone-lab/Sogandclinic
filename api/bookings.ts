import crypto from 'node:crypto';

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

function buildCorsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get('origin');
  if (!origin) return {};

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

  if (!isAllowed) return {};

  return {
    'Access-Control-Allow-Origin': origin,
    Vary: 'Origin',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };
}

function jsonResponse(
  body: unknown,
  status: number,
  corsHeaders: Record<string, string>
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...corsHeaders,
    },
  });
}

export async function OPTIONS(request: Request): Promise<Response> {
  return new Response(null, {
    status: 204,
    headers: buildCorsHeaders(request),
  });
}

export async function GET(request: Request): Promise<Response> {
  return jsonResponse({ ok: true }, 200, buildCorsHeaders(request));
}

export async function POST(request: Request): Promise<Response> {
  const corsHeaders = buildCorsHeaders(request);
  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim() || '';
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim() || '';

  if (!botToken || !chatId) {
    return jsonResponse(
      {
        error:
          'متغیرهای TELEGRAM_BOT_TOKEN و TELEGRAM_CHAT_ID در تنظیمات سرور وارد نشده‌اند.',
      },
      500,
      corsHeaders
    );
  }

  let body: Record<string, unknown> | null = null;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    body = null;
  }

  if (!body || typeof body !== 'object') {
    return jsonResponse({ error: 'اطلاعات ارسالی نامعتبر است.' }, 400, corsHeaders);
  }

  const treatment = typeof body.treatment === 'string' ? body.treatment.trim() : '';
  const year = typeof body.year === 'number' ? body.year : Number(body.year);
  const month = typeof body.month === 'number' ? body.month : Number(body.month);
  const day = typeof body.day === 'number' ? body.day : Number(body.day);
  const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
  const mobile = typeof body.mobile === 'string' ? body.mobile.trim() : '';

  if (!ALLOWED_TREATMENTS.has(treatment)) {
    return jsonResponse({ error: 'نوع خدمت انتخابی معتبر نیست.' }, 400, corsHeaders);
  }
  if (!Number.isInteger(year) || year < 1400 || year > 1450) {
    return jsonResponse({ error: 'سال شمسی نامعتبر است.' }, 400, corsHeaders);
  }
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    return jsonResponse({ error: 'ماه شمسی نامعتبر است.' }, 400, corsHeaders);
  }
  if (!Number.isInteger(day) || day < 1 || day > 31) {
    return jsonResponse({ error: 'روز شمسی نامعتبر است.' }, 400, corsHeaders);
  }
  if (fullName.length < 3 || fullName.length > 80) {
    return jsonResponse(
      { error: 'نام و نام خانوادگی باید بین ۳ تا ۸۰ کاراکتر باشد.' },
      400,
      corsHeaders
    );
  }
  if (!MOBILE_REGEX.test(mobile)) {
    return jsonResponse({ error: 'شماره موبایل معتبر نیست.' }, 400, corsHeaders);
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
      return jsonResponse(
        {
          error:
            'ارسال به تلگرام ناموفق بود. لطفاً توکن ربات، Chat ID و زدن /start در ربات را بررسی کنید.',
        },
        502,
        corsHeaders
      );
    }
  } catch {
    return jsonResponse({ error: 'ارتباط با سرویس تلگرام برقرار نشد.' }, 502, corsHeaders);
  }

  return jsonResponse(booking, 201, corsHeaders);
}
