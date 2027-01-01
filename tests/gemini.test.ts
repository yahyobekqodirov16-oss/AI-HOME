import { ApiError, type GoogleGenAI } from '@google/genai';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { geminiKeys } from '../server/services/gemini.js';

describe('several Gemini keys', () => {
  let asked: string[];
  let broken: Record<string, unknown>;
  const make = (keys: string[]) => {
    const gemini = geminiKeys(keys, (key) => key as unknown as GoogleGenAI);
    return () =>
      gemini(async (ai) => {
        const key = ai as unknown as string;
        asked.push(key);
        if (broken[key]) throw broken[key];
        return key;
      });
  };
  const fail = (status: number, message = '') => new ApiError({ status, message });
  beforeEach(() => {
    asked = [];
    broken = {};
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it('goes on to the next key at the limit and stays there, then comes round again', async () => {
    const ask = make(['a', 'b', 'c']);
    expect(await ask()).toBe('a');
    broken = { a: fail(429) };
    expect(await ask()).toBe('b');
    expect(await ask()).toBe('b');
    expect(asked).toEqual(['a', 'a', 'b', 'b']);
    broken = { b: fail(429), c: fail(429) };
    expect(await ask()).toBe('a');
  });

  it('passes over a wrong key', async () => {
    broken = { a: fail(400, 'API key not valid. Please pass a valid API key.'), b: fail(403) };
    expect(await make(['a', 'b', 'c'])()).toBe('c');
  });

  it('asks each key once when all are used up', async () => {
    broken = { a: fail(429), b: fail(429) };
    await expect(make(['a', 'b'])()).rejects.toMatchObject({ status: 429 });
    expect(asked).toEqual(['a', 'b']);
  });

  it('does not spend other keys on a problem they share', async () => {
    for (const error of [fail(400, 'Invalid image'), fail(503), new Error('timeout')]) {
      asked = [];
      broken = { a: error };
      await expect(make(['a', 'b'])()).rejects.toBe(error);
      expect(asked).toEqual(['a']);
    }
  });
});
