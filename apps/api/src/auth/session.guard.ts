import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { AuthContext, AuthService } from './auth.service.js';
import { readCookie, SESSION_COOKIE } from './session-token.js';

type AuthedRequest = Request & { auth?: AuthContext };

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthedRequest>();
    const { authorization, cookie } = request.headers;
    const token = authorization?.startsWith('Bearer ')
      ? authorization.slice('Bearer '.length)
      : readCookie(cookie, SESSION_COOKIE);
    const found = token ? await this.auth.authenticate(token) : undefined;
    if (!found) throw new UnauthorizedException('Log in to continue');
    request.auth = found;
    return true;
  }
}

// Gives a controller the logged-in user. Use only behind SessionGuard.
export const CurrentAuth = createParamDecorator(
  (_data: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<AuthedRequest>().auth,
);
