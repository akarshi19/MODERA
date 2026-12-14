import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Inject,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { CookieOptions, Response } from 'express';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';
import {
  type LoginInput,
  loginSchema,
  type RegisterInput,
  registerSchema,
} from './auth.schemas.js';
import { type AuthContext, AuthService, PublicUser } from './auth.service.js';
import { RateLimitGuard } from './rate-limit.guard.js';
import { CurrentAuth, SessionGuard } from './session.guard.js';
import { SESSION_COOKIE, SESSION_LIFETIME_MS } from './session-token.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  @Post('register')
  @UseGuards(RateLimitGuard)
  async register(
    @Body(new ZodValidationPipe(registerSchema)) body: RegisterInput,
    @Headers('user-agent') userAgent: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.register(body, userAgent);
    return this.signedIn(response, result, body.client);
  }

  @Post('login')
  @HttpCode(200)
  @UseGuards(RateLimitGuard)
  async login(
    @Body(new ZodValidationPipe(loginSchema)) body: LoginInput,
    @Headers('user-agent') userAgent: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.login(body, userAgent);
    return this.signedIn(response, result, body.client);
  }

  @Get('me')
  @UseGuards(SessionGuard)
  me(@CurrentAuth() { user }: AuthContext) {
    return { user };
  }

  @Post('logout')
  @HttpCode(204)
  @UseGuards(SessionGuard)
  async logout(
    @CurrentAuth() { sessionId }: AuthContext,
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.auth.logout(sessionId);
    response.clearCookie(SESSION_COOKIE, this.cookieOptions());
  }

  @Post('logout-all')
  @HttpCode(204)
  @UseGuards(SessionGuard)
  async logoutAll(
    @CurrentAuth() { user }: AuthContext,
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.auth.logoutAll(user.id);
    response.clearCookie(SESSION_COOKIE, this.cookieOptions());
  }

  // Browsers get the token in a cookie that scripts cannot read.
  private signedIn(
    response: Response,
    { user, token }: { user: PublicUser; token: string },
    client: 'web' | 'mobile',
  ) {
    if (client === 'mobile') return { user, token };
    response.cookie(SESSION_COOKIE, token, {
      ...this.cookieOptions(),
      maxAge: SESSION_LIFETIME_MS,
    });
    return { user };
  }

  private cookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.env.NODE_ENV === 'production',
      path: '/',
    };
  }
}
