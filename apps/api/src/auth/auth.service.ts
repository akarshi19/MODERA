import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { and, eq, gt, sql } from 'drizzle-orm';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';
import { DB, type Database } from '../database/database.module.js';
import { sessions, users } from '../database/schema.js';
import type { LoginInput, RegisterInput } from './auth.schemas.js';
import { hashPassword, verifyPassword } from './password.js';
import {
  createToken,
  hashToken,
  SESSION_LIFETIME_MS,
} from './session-token.js';

export interface PublicUser {
  id: string;
  email: string;
  displayName: string;
}

export interface AuthContext {
  user: PublicUser;
  sessionId: string;
}

const publicColumns = {
  id: users.id,
  email: users.email,
  displayName: users.displayName,
};

@Injectable()
export class AuthService {
  // Verified against when the email is unknown, so both failures take equally long.
  private readonly dummyHash = hashPassword(createToken());

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async register(input: RegisterInput, userAgent?: string) {
    if (!this.env.ALLOW_REGISTRATION) {
      throw new ForbiddenException('Registration is turned off');
    }
    const passwordHash = await hashPassword(input.password);
    // The unique index decides, so two simultaneous requests cannot both win.
    const [user] = await this.db
      .insert(users)
      .values({
        email: input.email,
        displayName: input.displayName,
        passwordHash,
      })
      .onConflictDoNothing()
      .returning(publicColumns);
    if (!user) throw new ConflictException('That email is already registered');
    return { user, token: await this.createSession(user.id, userAgent) };
  }

  async login(input: LoginInput, userAgent?: string) {
    const [found] = await this.db
      .select()
      .from(users)
      .where(eq(sql`lower(${users.email})`, input.email));
    const valid = await verifyPassword(
      input.password,
      found?.passwordHash ?? (await this.dummyHash),
    );
    if (!found || !valid) {
      throw new UnauthorizedException('Invalid email or password');
    }
    const user: PublicUser = {
      id: found.id,
      email: found.email,
      displayName: found.displayName,
    };
    return { user, token: await this.createSession(user.id, userAgent) };
  }

  async authenticate(token: string): Promise<AuthContext | undefined> {
    const [row] = await this.db
      .select({ sessionId: sessions.id, ...publicColumns })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(
        and(
          eq(sessions.tokenHash, hashToken(token)),
          gt(sessions.expiresAt, new Date()),
        ),
      );
    if (!row) return undefined;
    const { sessionId, ...user } = row;
    return { user, sessionId };
  }

  async logout(sessionId: string) {
    await this.db.delete(sessions).where(eq(sessions.id, sessionId));
  }

  async logoutAll(userId: string) {
    await this.db.delete(sessions).where(eq(sessions.userId, userId));
  }

  private async createSession(userId: string, userAgent?: string) {
    const token = createToken();
    await this.db.insert(sessions).values({
      userId,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + SESSION_LIFETIME_MS),
      userAgent: userAgent?.slice(0, 300),
    });
    return token;
  }
}
