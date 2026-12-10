import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DEMO_PASSWORD, HEADERS, setup, signIn, teardown, type Ctx } from './helpers.ts';

let ctx: Ctx;
beforeAll(async () => { ctx = await setup(); });
afterAll(async () => teardown(ctx));

const login = (email: string, password: string) =>
  ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', headers: HEADERS, payload: { email, password } });

describe('sign-in', () => {
  it('signs in with the right password and sets a secure session cookie', async () => {
    const res = await login('dinakar@360bc.local', DEMO_PASSWORD);
    expect(res.statusCode).toBe(200);
    expect(res.json().user).toMatchObject({ name: 'Dinakar', role: 'admin' });
    expect(res.json().user.passwordHash).toBeUndefined();
    const c = res.cookies.find((x) => x.name === 'c360_sid')!;
    expect(c).toMatchObject({ httpOnly: true, sameSite: 'Strict', path: '/' });
  });

  it('gives the same answer for a wrong email and a wrong password', async () => {
    const a = await login('nobody@360bc.local', 'whatever-password');
    const b = await login('vicky@360bc.local', 'whatever-password');
    expect(a.statusCode).toBe(401);
    expect(b.statusCode).toBe(401);
    expect(a.json().message).toBe(b.json().message);
  });

  it('locks the account after 5 wrong passwords, even with the right one', async () => {
    for (let i = 0; i < 4; i++) expect((await login('david@360bc.local', 'wrong-password')).statusCode).toBe(401);
    const fifth = await login('david@360bc.local', 'wrong-password');
    expect(fifth.json().message).toMatch(/locked/);
    const right = await login('david@360bc.local', DEMO_PASSWORD);
    expect(right.statusCode).toBe(423);
    const entries = await ctx.db.auditLog.findMany({ where: { action: 'account_locked' } });
    expect(entries).toHaveLength(1);
  });

  it('unlocks when the Super Admin resets the password, and forces a new one', async () => {
    const sa = await signIn(ctx.app, 'head@360bc.local');
    const david = await ctx.db.user.findUniqueOrThrow({ where: { email: 'david@360bc.local' } });
    const reset = await sa.post(`/users/${david.id}/reset-password`, { tempPassword: 'temporary-pass-1' });
    expect(reset.statusCode).toBe(200);

    const d = await signIn(ctx.app, 'david@360bc.local', 'temporary-pass-1');
    expect((await d.get('/jobs')).json().error).toBe('password_change_required');
    expect((await d.post('/auth/password', { current: 'temporary-pass-1', next: 'short' })).statusCode).toBe(400);
    expect((await d.post('/auth/password', { current: 'temporary-pass-1', next: 'davids-new-password' })).statusCode).toBe(200);
    expect((await d.get('/jobs')).statusCode).toBe(200);
  });

  it('rejects changes that lack the app header (CSRF defence)', async () => {
    const res = await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'hem@360bc.local', password: DEMO_PASSWORD } });
    expect(res.statusCode).toBe(403);
  });

  it('signs out: the old cookie stops working', async () => {
    const hem = await signIn(ctx.app, 'hem@360bc.local');
    expect((await hem.get('/auth/me')).statusCode).toBe(200);
    await hem.post('/auth/logout');
    expect((await hem.get('/auth/me')).statusCode).toBe(401);
  });

  it('turns away signed-out requests', async () => {
    const res = await ctx.app.inject({ method: 'GET', url: '/api/v1/jobs' });
    expect(res.statusCode).toBe(401);
  });
});

describe('users and roles', () => {
  it('lets only the Super Admin add people', async () => {
    const admin = await signIn(ctx.app, 'dinakar@360bc.local');
    const payload = { name: 'Asha', email: 'asha@360bc.local', role: 'member', title: 'Designer', tempPassword: 'welcome-asha-1' };
    expect((await admin.post('/users', payload)).statusCode).toBe(403);
    const sa = await signIn(ctx.app, 'head@360bc.local');
    const res = await sa.post('/users', payload);
    expect(res.statusCode).toBe(200);
    expect(res.json().user.mustChangePassword).toBe(true);
    expect((await sa.post('/users', payload)).statusCode).toBe(409);
  });

  it('hides the team list from members', async () => {
    const hem = await signIn(ctx.app, 'hem@360bc.local');
    expect((await hem.get('/users')).statusCode).toBe(403);
  });

  it('signs a person out everywhere when deactivated', async () => {
    const vicky = await signIn(ctx.app, 'vicky@360bc.local');
    const sa = await signIn(ctx.app, 'head@360bc.local');
    const v = await ctx.db.user.findUniqueOrThrow({ where: { email: 'vicky@360bc.local' } });
    expect((await sa.patch(`/users/${v.id}`, { isActive: false })).statusCode).toBe(200);
    expect((await vicky.get('/auth/me')).statusCode).toBe(401);
    expect((await login('vicky@360bc.local', DEMO_PASSWORD)).statusCode).toBe(401);
  });

  it('stops the Super Admin removing their own access', async () => {
    const sa = await signIn(ctx.app, 'head@360bc.local');
    const me = (await sa.get('/auth/me')).json().user;
    expect((await sa.patch(`/users/${me.id}`, { role: 'admin' })).statusCode).toBe(409);
  });
});

describe('rate limiting', () => {
  it('blocks the 11th sign-in attempt in a minute from one address', async () => {
    const { buildApp } = await import('../src/app.ts');
    const { loadConfig } = await import('../src/config.ts');
    const limited = await buildApp(loadConfig({ ...process.env, NODE_ENV: 'test', DATABASE_URL: process.env.TEST_DATABASE_URL, COOKIE_SECURE: 'false' }), ctx.db);
    const codes: number[] = [];
    for (let i = 0; i < 11; i++) {
      codes.push((await limited.inject({ method: 'POST', url: '/api/v1/auth/login', headers: HEADERS, payload: { email: 'nobody@360bc.local', password: 'x' } })).statusCode);
    }
    expect(codes.slice(0, 10).every((c) => c === 401)).toBe(true);
    expect(codes[10]).toBe(429);
    await limited.close();
  });
});
