import { jsonResponse, randomHex } from '../_lib/security';
import type { BookingItem, Env, PagesFunction, TreatmentType } from '../_lib/types';

const ALLOWED_TREATMENTS = new Set<string>([
  'فشیال',
  'درما پیلینگ',
  'پاکسازی پوست',
]);
const MOBILE_REGEX = /^09[0-9]{9}$/;

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!env.DB) {
    return jsonResponse(
      { error: 'اتصال دیتابیس D1 با نام بایندینگ DB تنظیم نشده است.' },
      500
    );
  }

  let body: Record<string, unknown> | null = null;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ error: 'اطلاعات ارسالی نامعتبر است.' }, 400);
  }

  if (!body || typeof body !== 'object') {
    return jsonResponse({ error: 'اطلاعات ارسالی نامعتبر است.' }, 400);
  }

  const treatment = typeof body.treatment === 'string' ? body.treatment.trim() : '';
  const year = typeof body.year === 'number' ? body.year : Number(body.year);
  const month = typeof body.month === 'number' ? body.month : Number(body.month);
  const day = typeof body.day === 'number' ? body.day : Number(body.day);
  const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
  const mobile = typeof body.mobile === 'string' ? body.mobile.trim() : '';

  if (!ALLOWED_TREATMENTS.has(treatment)) {
    return jsonResponse({ error: 'نوع خدمت انتخابی معتبر نیست.' }, 400);
  }
  if (!Number.isInteger(year) || year < 1400 || year > 1450) {
    return jsonResponse({ error: 'سال شمسی نامعتبر است.' }, 400);
  }
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    return jsonResponse({ error: 'ماه شمسی نامعتبر است.' }, 400);
  }
  if (!Number.isInteger(day) || day < 1 || day > 31) {
    return jsonResponse({ error: 'روز شمسی نامعتبر است.' }, 400);
  }
  if (fullName.length < 3 || fullName.length > 80) {
    return jsonResponse(
      { error: 'نام و نام خانوادگی باید بین ۳ تا ۸۰ کاراکتر باشد.' },
      400
    );
  }
  if (!MOBILE_REGEX.test(mobile)) {
    return jsonResponse({ error: 'شماره موبایل معتبر نیست.' }, 400);
  }

  const booking: BookingItem = {
    id: `bk_${Date.now()}_${randomHex(3)}`,
    treatment: treatment as TreatmentType,
    year,
    month,
    day,
    fullName,
    mobile,
    status: 'pending',
    createdAt: new Date().toISOString(),
  };

  await env.DB.prepare(
    `INSERT INTO bookings (id, treatment, year, month, day, full_name, mobile, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      booking.id,
      booking.treatment,
      booking.year,
      booking.month,
      booking.day,
      booking.fullName,
      booking.mobile,
      booking.status,
      booking.createdAt
    )
    .run();

  return jsonResponse(booking, 201);
};
