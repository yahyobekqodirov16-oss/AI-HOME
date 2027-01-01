import { describe, expect, it } from 'vitest';
import { loadEnv, withDefaults } from '../server/env.js';

const vercel = {
  DATABASE_URL: 'postgres://x',
  BOT_TOKEN: '1:test',
  VERCEL_ENV: 'production',
  VERCEL_PROJECT_PRODUCTION_URL: 'ai-home.example.app',
  VERCEL_BRANCH_URL: 'branch.example.app',
};

describe('settings on Vercel', () => {
  it('needs only the database and the bot token', () => {
    const env = loadEnv(vercel);
    expect(env.APP_URL).toBe('https://ai-home.example.app');
    expect(env.JWT_SECRET).toHaveLength(64);
    expect(env.JWT_SECRET).not.toBe(env.TELEGRAM_WEBHOOK_SECRET);
    expect(loadEnv(vercel).JWT_SECRET).toBe(env.JWT_SECRET);
    expect(loadEnv({ ...vercel, BOT_TOKEN: '1:other' }).JWT_SECRET).not.toBe(env.JWT_SECRET);
  });
  it('uses the branch address for a preview and prefers values entered by hand', () => {
    expect(loadEnv({ ...vercel, VERCEL_ENV: 'preview' }).APP_URL).toBe('https://branch.example.app');
    const env = loadEnv({ ...vercel, APP_URL: 'https://own.example', JWT_SECRET: 'j'.repeat(32) });
    expect(env).toMatchObject({ APP_URL: 'https://own.example', JWT_SECRET: 'j'.repeat(32) });
  });
  it('still refuses to start without a bot token', () => {
    expect(() => loadEnv({ ...vercel, BOT_TOKEN: undefined })).toThrow(/BOT_TOKEN/);
  });

  it('collects the Gemini keys in the order of their numbers', () => {
    expect(loadEnv({ ...vercel, GEMINI_API_KEY: '' }).GEMINI_API_KEYS).toEqual([]);
    const keys = {
      GEMINI_API_KEY_10: 'd',
      GEMINI_API_KEY_2: ' b\n',
      GEMINI_API_KEY: 'a',
      GEMINI_API_KEY_3: 'a',
      GEMINI_API_KEY_4: '',
    };
    expect(loadEnv({ ...vercel, ...keys }).GEMINI_API_KEYS).toEqual(['a', 'b', 'd']);
  });

  it('ignores a line break pasted after the token', () => {
    const clean = withDefaults({ BOT_TOKEN: '1:abc' });
    expect(withDefaults({ BOT_TOKEN: ' 1:abc\n' })).toEqual(clean);
  });
});
