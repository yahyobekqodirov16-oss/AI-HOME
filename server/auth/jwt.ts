import { SignJWT, jwtVerify } from 'jose';

const ALG = 'HS256';
const bytes = (secret: string) => new TextEncoder().encode(secret);

export async function signSession(telegramId: number, secret: string, ttlSeconds: number): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({})
    .setProtectedHeader({ alg: ALG })
    .setSubject(String(telegramId))
    .setIssuedAt(now)
    .setExpirationTime(now + ttlSeconds)
    .sign(bytes(secret));
}

export async function verifySession(token: string, secret: string): Promise<number> {
  const { payload } = await jwtVerify(token, bytes(secret), { algorithms: [ALG] });
  const id = Number(payload.sub);
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error('Malformed session token');
  return id;
}
