// Passwords, sessions and access checks.
import { hash, verify } from '@node-rs/argon2';
import { createHash, randomBytes } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Role, UserDTO } from '@cycle360/shared';
import type { Db } from './db.ts';
import { forbidden, HttpError } from './errors.ts';
import type { User } from './generated/prisma/client.ts';

export const COOKIE = 'c360_sid';
export const SESSION_DAYS = 7;
export const IDLE_HOURS = 12;
export const MAX_FAILED = 5;
export const LOCK_MINUTES = 15;

// Argon2id with OWASP-recommended settings (salted automatically).
const ARGON = { memoryCost: 19456, timeCost: 2, parallelism: 1 };
export const hashPassword = (pw: string) => hash(pw, ARGON);
export const checkPassword = (hashed: string, pw: string) => verify(hashed, pw).catch(() => false);
/** Used when the email is unknown, so a wrong email takes as long as a wrong password. */
export const DUMMY_HASH = await hashPassword('not-a-real-password-just-for-timing');

export const newToken = () => randomBytes(32).toString('base64url');
export const tokenHash = (t: string) => createHash('sha256').update(t).digest('hex');

export function toUserDTO(u: User): UserDTO {
  return {
    id: u.id, name: u.name, email: u.email, role: u.role as Role, title: u.title, isActive: u.isActive,
    mustChangePassword: u.mustChangePassword, lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
  };
}

declare module 'fastify' {
  interface FastifyRequest {
    user: User | null;
    sessionId: string | null;
  }
}

/** Reads the session cookie on every /api request and attaches the signed-in user. */
export function registerSessions(app: FastifyInstance, db: Db) {
  app.decorateRequest('user', null);
  app.decorateRequest('sessionId', null);

  app.addHook('onRequest', async (req) => {
    if (!req.url.startsWith('/api/')) return;

    // CSRF defence: every change must carry our custom header, which other sites can't send
    // without a CORS preflight that this server never allows. Cookies are also SameSite=strict.
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.headers['x-requested-with'] !== 'cycle360') {
      throw forbidden('Request blocked: missing app header.');
    }

    const token = req.cookies[COOKIE];
    if (!token) return;
    const s = await db.session.findUnique({ where: { tokenHash: tokenHash(token) }, include: { user: true } });
    const now = Date.now();
    if (!s || s.revokedAt || s.expiresAt.getTime() < now || s.lastSeenAt.getTime() < now - IDLE_HOURS * 3600_000) return;
    if (!s.user.isActive || s.user.deletedAt) return;
    req.user = s.user;
    req.sessionId = s.id;
    if (s.lastSeenAt.getTime() < now - 5 * 60_000) {
      await db.session.update({ where: { id: s.id }, data: { lastSeenAt: new Date(now) } });
    }
  });
}

const PASSWORD_FREE = new Set(['/api/v1/auth/me', '/api/v1/auth/password', '/api/v1/auth/logout']);

/** Route guard: signed in, password up to date, and (optionally) one of these roles. */
export function requireUser(roles?: Role[]) {
  return async (req: FastifyRequest) => {
    const u = req.user;
    if (!u) throw new HttpError(401, 'signed_out', 'Please sign in again.');
    if (u.mustChangePassword && !PASSWORD_FREE.has(req.routeOptions.url ?? '')) {
      throw new HttpError(403, 'password_change_required', 'Set a new password before you continue.');
    }
    if (roles && !roles.includes(u.role as Role)) throw forbidden();
  };
}

export const STAFF: Role[] = ['admin', 'super_admin'];
export const SUPER: Role[] = ['super_admin'];

export function setSessionCookie(reply: FastifyReply, token: string, secure: boolean) {
  reply.setCookie(COOKIE, token, { httpOnly: true, secure, sameSite: 'strict', path: '/', maxAge: SESSION_DAYS * 86400 });
}
export function clearSessionCookie(reply: FastifyReply, secure: boolean) {
  reply.clearCookie(COOKIE, { httpOnly: true, secure, sameSite: 'strict', path: '/' });
}

/** The signed-in user (route already guarded by requireUser). */
export const me = (req: FastifyRequest) => req.user as User;
