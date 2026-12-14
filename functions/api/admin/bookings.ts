import { jsonResponse, requireAdmin } from '../../_lib/security';
import type { BookingItem, BookingRow, Env, PagesFunction } from '../../_lib/types';

export const onRequestGet: PagesFunction<Env> = async (context) => {
  if (!context.env.DB) {
    return jsonResponse(
      { error: 'اتصال دیتابیس D1 با نام بایندینگ DB تنظیم نشده است.' },
      500
    );
  }

  const authFailure = await requireAdmin(context);
  if (authFailure) return authFailure;

  const result = await context.env.DB.prepare(
    `SELECT id, treatment, year, month, day, full_name, mobile, status, created_at, updated_at
     FROM bookings
     ORDER BY created_at DESC
     LIMIT 200`
  ).all<BookingRow>();

  const bookings: BookingItem[] = (result.results ?? []).map((row) => ({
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
  }));

  return jsonResponse({ bookings });
};
