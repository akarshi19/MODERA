import { parseEnv } from './env.js';

const DATABASE_URL = 'postgresql://user:secret@localhost:5432/modera';

describe('parseEnv', () => {
  it('applies defaults', () => {
    expect(parseEnv({ DATABASE_URL })).toMatchObject({
      NODE_ENV: 'development',
      PORT: 4000,
    });
  });

  it('names the missing variable', () => {
    expect(() => parseEnv({})).toThrow('DATABASE_URL');
  });

  it('does not repeat rejected values in the error', () => {
    expect(() =>
      parseEnv({ DATABASE_URL: 'mysql://user:secret@host/db' }),
    ).toThrow(expect.not.stringContaining('secret'));
  });
});
