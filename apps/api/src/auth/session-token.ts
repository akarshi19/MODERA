import { createHash, randomBytes } from 'node:crypto';

export const SESSION_COOKIE = 'modera_session';
export const SESSION_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;

export const createToken = () => randomBytes(32).toString('base64url');

// A fast hash is enough here: the token is random, so it cannot be guessed.
export const hashToken = (token: string) =>
  createHash('sha256').update(token).digest('hex');

export function readCookie(
  header: string | undefined,
  name: string,
): string | undefined {
  for (const part of header?.split(';') ?? []) {
    const [key, ...value] = part.trim().split('=');
    if (key === name) return value.join('=') || undefined;
  }
  return undefined;
}
