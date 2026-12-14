import { argon2, randomBytes, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(argon2);

// OWASP's minimum for argon2id: 19 MiB of memory and 2 passes.
const settings = { memory: 19456, passes: 2, parallelism: 1 };

async function hashWith(
  password: string,
  nonce: Buffer,
  options: typeof settings,
) {
  return derive('argon2id', {
    message: password,
    nonce,
    tagLength: 32,
    ...options,
  });
}

// The settings and salt are stored with the hash, so they can change later.
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await hashWith(password, salt, settings);
  const { memory, passes, parallelism } = settings;
  return [
    'argon2id',
    memory,
    passes,
    parallelism,
    salt.toString('base64url'),
    hash.toString('base64url'),
  ].join('$');
}

export async function verifyPassword(
  password: string,
  stored: string,
): Promise<boolean> {
  const [, memory, passes, parallelism, salt, hash] = stored.split('$');
  const expected = Buffer.from(hash, 'base64url');
  const actual = await hashWith(password, Buffer.from(salt, 'base64url'), {
    memory: Number(memory),
    passes: Number(passes),
    parallelism: Number(parallelism),
  });
  return timingSafeEqual(actual, expected);
}
