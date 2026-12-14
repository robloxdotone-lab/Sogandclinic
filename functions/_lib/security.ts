import type { Env, EventContext } from './types';

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const MAX_AUTH_ATTEMPTS = 12;
const AUTH_WINDOW_MS = 5 * 60 * 1000;
const PBKDF2_ITERATIONS = 100_000;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function fromHex(hex: string): Uint8Array {
  const clean = hex.trim();
  const bytes = new Uint8Array(clean.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export function randomHex(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return toHex(bytes);
}

async function sha256Bytes(value: string): Promise<Uint8Array> {
  const buf = await crypto.subtle.digest(
    'SHA-256',
    toArrayBuffer(textEncoder.encode(value))
  );
  return new Uint8Array(buf);
}

async function derivePbkdf2Hex(password: string, saltHex: string): Promise<string> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    toArrayBuffer(textEncoder.encode(password)),
    'PBKDF2',
    false,
    ['deriveBits']
  );

  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(fromHex(saltHex)),
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );

  return toHex(new Uint8Array(bits));
}

export function getEnvPasscode(env: Env): string {
  return typeof env.ADMIN_PASSCODE === 'string' ? env.ADMIN_PASSCODE.trim() : '';
}

interface StoredCredential {
  salt: string;
  hash: string;
  claimedAt: string;
}

async function getClaimedCredential(env: Env): Promise<StoredCredential | null> {
  const row = await env.DB.prepare(
    'SELECT value FROM admin_settings WHERE key = ?'
  )
    .bind('admin_passcode_hash')
    .first<{ value: string }>();

  if (!row?.value) return null;
  try {
    const parsed = JSON.parse(row.value) as StoredCredential;
    if (parsed && typeof parsed.salt === 'string' && typeof parsed.hash === 'string') {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export async function isPasscodeConfigured(env: Env): Promise<boolean> {
  if (getEnvPasscode(env)) return true;
  const claimed = await getClaimedCredential(env);
  return claimed !== null;
}

export async function claimAdminPassword(
  env: Env,
  password: string
): Promise<boolean> {
  if (getEnvPasscode(env)) return false;

  const salt = randomHex(16);
  const hash = await derivePbkdf2Hex(password, salt);
  const payload: StoredCredential = {
    salt,
    hash,
    claimedAt: new Date().toISOString(),
  };

  const result = await env.DB.prepare(
    'INSERT OR IGNORE INTO admin_settings (key, value) VALUES (?, ?)'
  )
    .bind('admin_passcode_hash', JSON.stringify(payload))
    .run();

  return (result.meta.changes ?? 0) > 0;
}

export async function verifyAdminPassword(
  env: Env,
  candidate: string
): Promise<boolean> {
  const envPasscode = getEnvPasscode(env);
  if (envPasscode) {
    const [a, b] = await Promise.all([
      sha256Bytes(candidate),
      sha256Bytes(envPasscode),
    ]);
    return timingSafeEqualBytes(a, b);
  }

  const stored = await getClaimedCredential(env);
  if (!stored) return false;

  const candidateHex = await derivePbkdf2Hex(candidate, stored.salt);
  return timingSafeEqualBytes(fromHex(candidateHex), fromHex(stored.hash));
}

async function getSessionSecret(env: Env): Promise<string> {
  const envSecret =
    typeof env.SESSION_SECRET === 'string' ? env.SESSION_SECRET.trim() : '';
  if (envSecret) return envSecret;

  const existing = await env.DB.prepare(
    'SELECT value FROM admin_settings WHERE key = ?'
  )
    .bind('session_secret')
    .first<{ value: string }>();

  if (existing?.value) return existing.value;

  const generated = randomHex(32);
  await env.DB.prepare(
    'INSERT OR IGNORE INTO admin_settings (key, value) VALUES (?, ?)'
  )
    .bind('session_secret', generated)
    .run();

  const confirmed = await env.DB.prepare(
    'SELECT value FROM admin_settings WHERE key = ?'
  )
    .bind('session_secret')
    .first<{ value: string }>();

  return confirmed?.value || generated;
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    toArrayBuffer(textEncoder.encode(secret)),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

export async function signAdminToken(env: Env): Promise<string> {
  const secret = await getSessionSecret(env);
  const key = await importHmacKey(secret);
  const payloadObj = {
    role: 'admin',
    iat: Date.now(),
    exp: Date.now() + SESSION_TTL_MS,
    jti: randomHex(12),
  };
  const payload = toBase64Url(textEncoder.encode(JSON.stringify(payloadObj)));
  const sigBuf = await crypto.subtle.sign(
    'HMAC',
    key,
    toArrayBuffer(textEncoder.encode(payload))
  );
  const sig = toBase64Url(new Uint8Array(sigBuf));
  return `${payload}.${sig}`;
}

export async function verifyAdminToken(
  env: Env,
  token: string
): Promise<boolean> {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  if (!payload || !sig) return false;

  try {
    const secret = await getSessionSecret(env);
    const key = await importHmacKey(secret);
    const sigBytes = fromBase64Url(sig);
    const validSig = await crypto.subtle.verify(
      'HMAC',
      key,
      toArrayBuffer(sigBytes),
      toArrayBuffer(textEncoder.encode(payload))
    );
    if (!validSig) return false;

    const decoded = JSON.parse(
      textDecoder.decode(fromBase64Url(payload))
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

export async function requireAdmin<TParams extends string = string>(
  context: EventContext<Env, TParams>
): Promise<Response | null> {
  const authHeader = context.request.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return jsonResponse({ error: 'احراز هویت مدیریت الزامی است.' }, 401);
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const isValid = await verifyAdminToken(context.env, token);
  if (!isValid) {
    return jsonResponse({ error: 'نشست مدیریت منقضی یا نامعتبر است.' }, 401);
  }
  return null;
}

export function getClientIp(request: Request): string {
  const cfIp = request.headers.get('CF-Connecting-IP');
  if (cfIp) return cfIp.trim();
  const forwarded = request.headers.get('X-Forwarded-For');
  if (forwarded) return forwarded.split(',')[0].trim();
  return 'unknown';
}

export async function checkRateLimit(env: Env, ip: string): Promise<boolean> {
  const now = Date.now();
  const row = await env.DB.prepare(
    'SELECT count, reset_at FROM auth_rate_limits WHERE ip = ?'
  )
    .bind(ip)
    .first<{ count: number; reset_at: number }>();

  if (!row || row.reset_at <= now) {
    await env.DB.prepare(
      'INSERT OR REPLACE INTO auth_rate_limits (ip, count, reset_at) VALUES (?, ?, ?)'
    )
      .bind(ip, 1, now + AUTH_WINDOW_MS)
      .run();
    return true;
  }

  if (row.count >= MAX_AUTH_ATTEMPTS) {
    return false;
  }

  await env.DB.prepare(
    'UPDATE auth_rate_limits SET count = count + 1 WHERE ip = ?'
  )
    .bind(ip)
    .run();
  return true;
}

export async function clearRateLimit(env: Env, ip: string): Promise<void> {
  await env.DB.prepare('DELETE FROM auth_rate_limits WHERE ip = ?')
    .bind(ip)
    .run();
}
