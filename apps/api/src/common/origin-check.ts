import type { NextFunction, Request, Response } from 'express';
import { readCookie, SESSION_COOKIE } from '../auth/session-token.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

// CSRF defence: another website must not be able to act using your cookie.
export function originCheck(allowed: string[]) {
  return (request: Request, response: Response, next: NextFunction) => {
    const { origin, cookie } = request.headers;
    const usesCookie = readCookie(cookie, SESSION_COOKIE) !== undefined;
    const rejected = origin ? !allowed.includes(origin) : usesCookie;
    if (!SAFE_METHODS.has(request.method) && rejected) {
      response
        .status(403)
        .type('application/problem+json')
        .send(
          JSON.stringify({
            title: 'Forbidden',
            status: 403,
            detail: 'Request origin is not allowed',
          }),
        );
      return;
    }
    next();
  };
}
