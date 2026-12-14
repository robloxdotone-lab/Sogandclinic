import {
  checkRateLimit,
  clearRateLimit,
  getClientIp,
  isPasscodeConfigured,
  jsonResponse,
  signAdminToken,
  verifyAdminPassword,
} from '../../_lib/security';
import type { Env, PagesFunction } from '../../_lib/types';

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!env.DB) {
    return jsonResponse(
      { error: 'اتصال دیتابیس D1 با نام بایندینگ DB تنظیم نشده است.' },
      500
    );
  }

  const ip = getClientIp(request);
  const allowed = await checkRateLimit(env, ip);
  if (!allowed) {
    return jsonResponse(
      { error: 'تعداد تلاش بیش از حد مجاز است. کمی بعد امتحان کنید.' },
      429
    );
  }

  if (!(await isPasscodeConfigured(env))) {
    return jsonResponse({ error: 'ابتدا رمز ورود مدیریت را تنظیم کنید.' }, 400);
  }

  let body: Record<string, unknown> | null = null;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ error: 'اطلاعات ارسالی نامعتبر است.' }, 400);
  }

  const password = typeof body?.password === 'string' ? body.password : '';
  if (!password || password.length > 128) {
    return jsonResponse({ error: 'لطفاً رمز عبور را وارد کنید.' }, 400);
  }

  const valid = await verifyAdminPassword(env, password);
  if (!valid) {
    return jsonResponse({ error: 'رمز عبور اشتباه است.' }, 401);
  }

  await clearRateLimit(env, ip);
  const token = await signAdminToken(env);
  return jsonResponse({ token });
};
