import { createHmac } from 'node:crypto';
import { z } from 'zod';

const emptyToUndefined = (v: unknown) => (v === '' ? undefined : v);

export const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  /** Token from @BotFather. */
  BOT_TOKEN: z.string().regex(/^\d+:.+$/, 'BOT_TOKEN must look like 123:abc'),
  BOT_USERNAME: z.string().default(''),
  /** Public https address of this deployment, opened by the bot's button. */
  APP_URL: z.url(),
  JWT_SECRET: z.string().min(32),
  JWT_TTL_SECONDS: z.coerce.number().int().positive().default(43_200),
  INITDATA_MAX_AGE_SECONDS: z.coerce.number().int().positive().default(86_400),
  /** Telegram allows A-Z, a-z, 0-9, _ and - here. */
  TELEGRAM_WEBHOOK_SECRET: z.string().regex(/^[\w-]{24,256}$/),
  /** The computer that draws the pictures of the catalogs shows this key. */
  WORKER_KEY: z.string().min(24),
  ADMIN_TELEGRAM_IDS: z
    .string()
    .default('')
    .transform((s) =>
      s
        .split(',')
        .map((x) => Number(x.trim()))
        .filter((n) => Number.isInteger(n) && n > 0),
    ),
  /** Collected by withDefaults from GEMINI_API_KEY, GEMINI_API_KEY_2 and so on. Without any the catalog still works. */
  GEMINI_API_KEYS: z
    .string()
    .default('')
    .transform((s) => [...new Set(s.split(/[\s,;]+/).filter(Boolean))]),
  GEMINI_MODEL: z.preprocess(emptyToUndefined, z.string().default('gemini-3.5-flash-lite')),
  /** Storage for the pictures, collected by withDefaults from S3_ENDPOINT and the other three. Without it they stay in the database. */
  FILES: z
    .object({ endpoint: z.string(), bucket: z.string(), id: z.string(), secret: z.string(), region: z.string().optional() })
    .optional(),
  FILES_FOLDER: z.string().default('local'),
  DAILY_CATALOG_LIMIT: z.coerce.number().int().positive().default(3),
  DAILY_AI_LIMIT: z.coerce.number().int().positive().default(3),
  /** Questions of one customer in the AI chat. */
  DAILY_CHAT_LIMIT: z.coerce.number().int().positive().default(20),
});
export type Env = z.infer<typeof envSchema>;

/** GEMINI_API_KEY first, then GEMINI_API_KEY_2, GEMINI_API_KEY_3... in the order of their numbers. */
function geminiKeyList(source: Record<string, string | undefined>): string {
  return Object.keys(source)
    .map((name) => ({ name, match: /^GEMINI_API_KEY(?:_(\d+))?$/.exec(name) }))
    .filter((x) => x.match)
    .sort((a, b) => Number(a.match?.[1] ?? 0) - Number(b.match?.[1] ?? 0))
    .map((x) => source[x.name] ?? '')
    .join(',');
}

/** All four or nothing: a half entered storage must not stop the app. */
function fileStorage(source: Record<string, string | undefined>): Env['FILES'] {
  const [address, bucket, id, secret] = ['S3_ENDPOINT', 'S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY'].map((name) => source[name]?.trim());
  if (!address && !bucket && !id && !secret) return undefined;
  // Cloudflare shows the address with the bucket at its end, and some copy it without https.
  const url = URL.parse(/^https?:/.test(address ?? '') ? (address ?? '') : `https://${address}`);
  if (!address || !url || !bucket || !id || !secret) {
    console.warn('File storage is off: S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY are all needed');
    return undefined;
  }
  const region = source.S3_REGION?.trim();
  return { endpoint: url.origin, bucket, id, secret, ...(region && { region }) };
}

/**
 * Fills in what the deployment already knows, so that only the bot token has to be entered by hand.
 * The two secrets are derived one-way from the token: as private as the token, and changed together with it.
 */
export function withDefaults(source: Record<string, string | undefined>): Record<string, unknown> {
  // A pasted line break would still reach Telegram but break every signature check.
  const token = source.BOT_TOKEN?.trim();
  const derive = (name: string) => (token ? createHmac('sha256', token).update(`ai-home:${name}`).digest('hex') : undefined);
  const host = source.VERCEL_ENV === 'production' ? source.VERCEL_PROJECT_PRODUCTION_URL : source.VERCEL_BRANCH_URL;
  return {
    ...source,
    BOT_TOKEN: token,
    GEMINI_API_KEYS: geminiKeyList(source),
    FILES: fileStorage(source),
    FILES_FOLDER: source.VERCEL_ENV || undefined,
    APP_URL: source.APP_URL || (host ? `https://${host}` : undefined),
    JWT_SECRET: source.JWT_SECRET || derive('jwt'),
    WORKER_KEY: source.WORKER_KEY || derive('worker'),
    TELEGRAM_WEBHOOK_SECRET: source.TELEGRAM_WEBHOOK_SECRET || derive('webhook'),
  };
}

export function loadEnv(source: Record<string, string | undefined> = process.env): Env {
  const parsed = envSchema.safeParse(withDefaults(source));
  if (!parsed.success) {
    const names = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
    throw new Error(`Invalid environment: ${names.join('; ')}`);
  }
  return parsed.data;
}
