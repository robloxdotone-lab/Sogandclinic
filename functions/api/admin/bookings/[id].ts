import { jsonResponse, requireAdmin } from '../../../_lib/security';
import type {
  BookingItem,
  BookingRow,
  BookingStatus,
  Env,
  PagesFunction,
} from '../../../_lib/types';

const BOOKING_ID_REGEX = /^[a-zA-Z0-9_-]{3,128}$/;
const ALLOWED_STATUSES = new Set<string>([
  'pending',
  'confirmed',
  'completed',
  'cancelled',
]);

export const onRequestPatch: PagesFunction<Env, 'id'> = async (context) => {
  if (!context.env.DB) {
    return jsonResponse(
      { error: 'اتصال دیتابیس D1 با نام بایندینگ DB تنظیم نشده است.' },
      500
    );
  }

  const authFailure = await requireAdmin(context);
  if (authFailure) return authFailure;

  const id = context.params.id;
  if (!id || !BOOKING_ID_REGEX.test(id)) {
    return jsonResponse({ error: 'شناسه نوبت نامعتبر است.' }, 400);
  }

  let body: Record<string, unknown> | null = null;
  try {
    body = (await context.request.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ error: 'اطلاعات ارسالی نامعتبر است.' }, 400);
  }

  const nextStatus = typeof body?.status === 'string' ? body.status : '';
  if (!ALLOWED_STATUSES.has(nextStatus)) {
    return jsonResponse({ error: 'وضعیت انتخابی نامعتبر است.' }, 400);
  }

  const updatedAt = new Date().toISOString();
  const updateResult = await context.env.DB.prepare(
    'UPDATE bookings SET status = ?, updated_at = ? WHERE id = ?'
  )
    .bind(nextStatus as BookingStatus, updatedAt, id)
    .run();

  if ((updateResult.meta.changes ?? 0) === 0) {
    return jsonResponse({ error: 'نوبت پیدا نشد.' }, 404);
  }

  const row = await context.env.DB.prepare(
    `SELECT id, treatment, year, month, day, full_name, mobile, status, created_at, updated_at
     FROM bookings WHERE id = ?`
  )
    .bind(id)
    .first<BookingRow>();

  if (!row) {
    return jsonResponse({ error: 'نوبت پیدا نشد.' }, 404);
  }

  const booking: BookingItem = {
    id: row.id,
    treatment: row.treatment,
    year: row.year,
    month: row.month,
    day: row.day,
    fullName: row.full_name,
    mobile: row.mobile,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };

  return jsonResponse(booking);
};

export const onRequestDelete: PagesFunction<Env, 'id'> = async (context) => {
  if (!context.env.DB) {
    return jsonResponse(
      { error: 'اتصال دیتابیس D1 با نام بایندینگ DB تنظیم نشده است.' },
      500
    );
  }

  const authFailure = await requireAdmin(context);
  if (authFailure) return authFailure;

  const id = context.params.id;
  if (!id || !BOOKING_ID_REGEX.test(id)) {
    return jsonResponse({ error: 'شناسه نوبت نامعتبر است.' }, 400);
  }

  const result = await context.env.DB.prepare(
    'DELETE FROM bookings WHERE id = ?'
  )
    .bind(id)
    .run();

  if ((result.meta.changes ?? 0) === 0) {
    return jsonResponse({ error: 'نوبت پیدا نشد.' }, 404);
  }

  return jsonResponse({ ok: true });
};
