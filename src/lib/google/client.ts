// google api access with one service account and answers kept in memory
import { createSign } from 'node:crypto';
import { getSecret } from 'astro:env/server';

export const READ_SCOPE =
  'https://www.googleapis.com/auth/webmasters.readonly https://www.googleapis.com/auth/analytics.readonly';
export const SITEMAP_SCOPE = 'https://www.googleapis.com/auth/webmasters';

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const TIMEOUT_MS = 25_000;

/** an environment variable is missing or unusable */
export class NotConfigured extends Error {
  constructor(readonly missing: string[], message = `Missing ${missing.join(', ')}`) {
    super(message);
  }
}

/** a call google refused or failed with the reason google gave as the message */
export class GoogleError extends Error {
  constructor(message: string, readonly status: number, readonly reason: string) {
    super(message);
  }
}

// read at runtime so the values never end up in the build output
export function required(name: string): string {
  const value = getSecret(name)?.trim();
  if (!value) throw new NotConfigured([name]);
  return value;
}

interface Account {
  client_email: string;
  private_key: string;
}

function account(): Account {
  const raw = required('GOOGLE_SERVICE_ACCOUNT_KEY');
  // parse errors quote their input so the original error is dropped
  try {
    const key = JSON.parse(Buffer.from(raw, 'base64').toString('utf8')) as Account;
    if (key.client_email && key.private_key) return key;
  } catch {
    // handled below
  }
  throw new NotConfigured(['GOOGLE_SERVICE_ACCOUNT_KEY'], 'GOOGLE_SERVICE_ACCOUNT_KEY is not a base64 encoded service account key');
}

async function send(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (err) {
    const late = err instanceof Error && err.name === 'TimeoutError';
    throw new GoogleError(late ? 'Google did not answer in time' : 'Google could not be reached', 504, late ? 'TIMEOUT' : 'NETWORK');
  }
}

const tokens = new Map<string, { until: number; value: Promise<string> }>();

/** an access token reused until a minute before it expires */
function token(scope: string): Promise<string> {
  const hit = tokens.get(scope);
  if (hit && hit.until > Date.now()) return hit.value;
  const entry = { until: Date.now() + TIMEOUT_MS, value: Promise.resolve('') };
  entry.value = mint(scope).then(({ value, seconds }) => {
    entry.until = Date.now() + (seconds - 60) * 1000;
    return value;
  });
  entry.value.catch(() => { if (tokens.get(scope) === entry) tokens.delete(scope); });
  tokens.set(scope, entry);
  return entry.value;
}

async function mint(scope: string) {
  const key = account();
  const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ iss: key.client_email, scope, aud: TOKEN_URL, iat: now, exp: now + 3600 })}`;
  let signature: string;
  try {
    signature = createSign('RSA-SHA256').update(unsigned).sign(key.private_key).toString('base64url');
  } catch {
    throw new NotConfigured(['GOOGLE_SERVICE_ACCOUNT_KEY'], 'The private key in GOOGLE_SERVICE_ACCOUNT_KEY cannot sign');
  }
  const res = await send(TOKEN_URL, {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${signature}` }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    access_token?: string; expires_in?: number; error?: string; error_description?: string;
  };
  if (!res.ok || !data.access_token) {
    throw new GoogleError(data.error_description || data.error || `Sign-in failed (${res.status})`, res.status, data.error || 'TOKEN');
  }
  return { value: data.access_token, seconds: data.expires_in ?? 3600 };
}

/** one json call where an empty answer comes back as undefined */
export async function google<T>(method: string, url: string, body?: unknown, scope = READ_SCOPE): Promise<T> {
  const res = await send(url, {
    method,
    headers: {
      Authorization: `Bearer ${await token(scope)}`,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data: unknown;
  try {
    data = text ? JSON.parse(text) : undefined;
  } catch {
    data = undefined;
  }
  if (res.ok) return data as T;
  if (res.status === 401) tokens.delete(scope);
  const error = (data as { error?: { message?: string; status?: string; errors?: { reason?: string }[] } } | undefined)?.error;
  throw new GoogleError(error?.message || `Google answered ${res.status}`, res.status, error?.status || error?.errors?.[0]?.reason || 'UNKNOWN');
}

const MAX_ANSWERS = 300;
const FAILURE_MS = 60_000;
const answers = new Map<string, { until: number; value: Promise<unknown> }>();

/** runs load once per key until the time is up and shares the answer in flight */
export function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = answers.get(key);
  if (hit && hit.until > Date.now()) return hit.value as Promise<T>;
  const entry = { until: Date.now() + ttlMs, value: load() as Promise<unknown> };
  // quota and server errors are held because repeating them counts against the property
  entry.value.catch((err) => {
    if (answers.get(key) !== entry) return;
    if (err instanceof GoogleError && (err.status === 429 || err.status >= 500)) entry.until = Date.now() + FAILURE_MS;
    else answers.delete(key);
  });
  answers.delete(key);
  answers.set(key, entry);
  for (const oldest of answers.keys()) {
    if (answers.size <= MAX_ANSWERS) break;
    answers.delete(oldest);
  }
  return entry.value as Promise<T>;
}

/** drops every answer whose key starts with the prefix */
export function forget(prefix: string) {
  for (const key of answers.keys()) if (key.startsWith(prefix)) answers.delete(key);
}
