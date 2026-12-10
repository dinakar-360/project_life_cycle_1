import { changePasswordInput, loginInput } from '@cycle360/shared';
import type { FastifyInstance } from 'fastify';
import { audit } from '../audit.ts';
import {
  checkPassword, clearSessionCookie, DUMMY_HASH, hashPassword, LOCK_MINUTES, MAX_FAILED, me, newToken,
  requireUser, SESSION_DAYS, setSessionCookie, tokenHash, toUserDTO,
} from '../auth.ts';
import type { Db } from '../db.ts';
import { HttpError, parse } from '../errors.ts';

const WRONG = 'That email and password don’t match.';

export function authRoutes(app: FastifyInstance, db: Db, secure: boolean, loginLimit = 10) {
  app.post('/auth/login', { config: { rateLimit: { max: loginLimit, timeWindow: '1 minute' } } }, async (req, reply) => {
    const { email, password } = parse(loginInput, req.body);
    const user = await db.user.findUnique({ where: { email } });

    if (!user || !user.isActive || user.deletedAt) {
      await checkPassword(DUMMY_HASH, password); // same timing as a real check
      await audit(db, req, 'login_failed', { after: { email } });
      throw new HttpError(401, 'wrong_login', WRONG);
    }
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      const mins = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60_000);
      throw new HttpError(423, 'locked', `Too many wrong passwords. Try again in ${mins} minute${mins === 1 ? '' : 's'}, or ask the Super Admin to reset it.`);
    }
    if (!(await checkPassword(user.passwordHash, password))) {
      const failed = user.failedLogins + 1;
      const lock = failed >= MAX_FAILED;
      await db.user.update({
        where: { id: user.id },
        data: lock ? { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60_000) } : { failedLogins: failed },
      });
      await audit(db, req, lock ? 'account_locked' : 'login_failed', { actorId: user.id, entity: 'user', entityId: user.id });
      throw new HttpError(401, 'wrong_login', lock ? `${WRONG} The account is now locked for ${LOCK_MINUTES} minutes.` : WRONG);
    }

    const token = newToken();
    const [updated] = await db.$transaction([
      db.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() } }),
      db.session.create({
        data: {
          userId: user.id, tokenHash: tokenHash(token), expiresAt: new Date(Date.now() + SESSION_DAYS * 86400_000),
          ip: req.ip, device: String(req.headers['user-agent'] ?? '').slice(0, 200),
        },
      }),
    ]);
    await audit(db, req, 'login', { actorId: user.id, entity: 'user', entityId: user.id });
    setSessionCookie(reply, token, secure);
    return { user: toUserDTO(updated) };
  });

  app.get('/auth/me', { preHandler: requireUser() }, async (req) => ({ user: toUserDTO(me(req)) }));

  app.post('/auth/logout', async (req, reply) => {
    if (req.sessionId) await db.session.update({ where: { id: req.sessionId }, data: { revokedAt: new Date() } });
    clearSessionCookie(reply, secure);
    return { ok: true };
  });

  app.post('/auth/logout-all', { preHandler: requireUser() }, async (req, reply) => {
    await db.session.updateMany({ where: { userId: me(req).id, revokedAt: null }, data: { revokedAt: new Date() } });
    await audit(db, req, 'logout_all', { entity: 'user', entityId: me(req).id });
    clearSessionCookie(reply, secure);
    return { ok: true };
  });

  app.post('/auth/password', { preHandler: requireUser(), config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req) => {
    const { current, next } = parse(changePasswordInput, req.body);
    const user = me(req);
    if (!(await checkPassword(user.passwordHash, current))) throw new HttpError(400, 'wrong_password', 'Your current password isn’t right.');
    if (current === next) throw new HttpError(400, 'same_password', 'Choose a password different from the current one.');
    const updated = await db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(next), mustChangePassword: false } });
    // Sign out every other device.
    await db.session.updateMany({ where: { userId: user.id, revokedAt: null, NOT: { id: req.sessionId ?? '' } }, data: { revokedAt: new Date() } });
    await audit(db, req, 'password_changed', { entity: 'user', entityId: user.id });
    return { user: toUserDTO(updated) };
  });
}
