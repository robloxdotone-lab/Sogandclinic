import {
  getEnvPasscode,
  isPasscodeConfigured,
  jsonResponse,
} from '../../_lib/security';
import type { Env, PagesFunction } from '../../_lib/types';

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  if (!env.DB) {
    return jsonResponse(
      { error: 'اتصال دیتابیس D1 با نام بایندینگ DB تنظیم نشده است.' },
      500
    );
  }

  const configured = await isPasscodeConfigured(env);
  return jsonResponse({
    needsSetup: !configured,
    envManaged: Boolean(getEnvPasscode(env)),
  });
};
