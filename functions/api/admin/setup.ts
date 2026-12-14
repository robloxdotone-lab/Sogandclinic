import {
  checkRateLimit,
  claimAdminPassword,
  getClientIp,
  isPasscodeConfigured,
  jsonResponse,
  signAdminToken,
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

  if (await isPasscodeConfigured(env)) {
    return jsonResponse({ error: 'رمز مدیریت قبلاً تنظیم شده است.' }, 409);
  }

  let body: Record<string, unknown> | null = null;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ error: 'اطلاعات ارسالی نامعتبر است.' }, 400);
  }

  const password = typeof body?.password === 'string' ? body.password : '';
  if (password.length < 8 || password.length > 128) {
    return jsonResponse(
      { error: 'رمز عبور باید بین ۸ تا ۱۲۸ کاراکتر باشد.' },
      400
    );
  }

  const claimed = await claimAdminPassword(env, password);
  if (!claimed) {
    return jsonResponse({ error: 'رمز مدیریت قبلاً تنظیم شده است.' }, 409);
  }

  const token = await signAdminToken(env);
  return jsonResponse({ token }, 201);
};
