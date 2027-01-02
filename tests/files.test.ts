import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { loadEnv } from '../server/env.js';
import { keep, readFile, s3Files } from '../server/services/files.js';

const base = { DATABASE_URL: 'x', BOT_TOKEN: '1:abc', APP_URL: 'https://example.test' };
const keys = { S3_ENDPOINT: 'https://abc.r2.cloudflarestorage.com/ai-home', S3_BUCKET: 'ai-home', S3_ACCESS_KEY_ID: ' id\n', S3_SECRET_ACCESS_KEY: 'secret' };

describe('keys of the file storage', () => {
  it('are taken as Cloudflare shows them', () => {
    const env = loadEnv({ ...base, ...keys, VERCEL_ENV: 'production' });
    expect(env.FILES).toEqual({ endpoint: 'https://abc.r2.cloudflarestorage.com', bucket: 'ai-home', id: 'id', secret: 'secret' });
    expect(env.FILES_FOLDER).toBe('production');
    expect(loadEnv({ ...base, ...keys, S3_ENDPOINT: 'abc.r2.cloudflarestorage.com' }).FILES?.endpoint).toBe('https://abc.r2.cloudflarestorage.com');
  });
  it('half entered do not stop the app', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(loadEnv({ ...base, ...keys, S3_BUCKET: '' }).FILES).toBeUndefined();
    expect(warn).toHaveBeenCalledOnce();
    warn.mockClear();
    expect(loadEnv(base).FILES).toBeUndefined();
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe('file storage', () => {
  const kept = new Map<string, Buffer>();
  let broken = false;
  let server: Server;
  let files: ReturnType<typeof s3Files>;
  beforeAll(async () => {
    server = createServer((req, res) => {
      const parts: Buffer[] = [];
      req.on('data', (d: Buffer) => parts.push(d));
      req.on('end', () => {
        const path = req.url ?? '';
        if (broken || !req.headers.authorization?.startsWith('AWS4-HMAC-SHA256 Credential=id/')) return res.writeHead(403).end('<Error><Code>AccessDenied</Code></Error>');
        if (req.method === 'PUT') kept.set(path, Buffer.concat(parts));
        if (req.method === 'DELETE') kept.delete(path);
        const body = kept.get(path);
        if (req.method === 'GET' && !body) return res.writeHead(404).end(`<Error><Code>${path.startsWith('/b/') ? 'NoSuchKey' : 'NoSuchBucket'}</Code></Error>`);
        res.writeHead(200).end(req.method === 'GET' ? body : undefined);
      });
    }).listen(0);
    await new Promise((r) => server.once('listening', r));
    const at = (bucket: string) => s3Files({ endpoint: `http://localhost:${(server.address() as AddressInfo).port}`, bucket, id: 'id', secret: 's', region: 'auto' }, 'preview');
    files = at('b');
    await expect(at('other').get('x')).rejects.toThrow('NoSuchBucket');
  });
  afterAll(() => void server.close());

  it('gives back what was put there, and says when it is gone', async () => {
    const row = await keep(files, 'katalog', Buffer.from('rasm'));
    expect(row).toMatchObject({ data: null, fileBytes: 4, fileKey: expect.stringMatching(/^preview\/katalog\/[\w-]{36}\.jpg$/) as string });
    expect((await readFile(files, row))?.toString()).toBe('rasm');
    await files.remove(row.fileKey!);
    expect(await readFile(files, row)).toBeNull();
    await expect(readFile(null, row)).rejects.toThrow('keys are missing');
  });
  it('loses nothing when it does not answer: the picture stays in the database', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    broken = true;
    const row = await keep(files, 'fikr', Buffer.from('rasm'));
    expect(row).toEqual({ data: Buffer.from('rasm'), fileKey: null, fileBytes: null });
    expect(String(error.mock.calls[0]?.[1])).toContain('AccessDenied');
    broken = false;
    error.mockRestore();
  });
});
