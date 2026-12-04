import { createHmac } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../api/src/app.js';
import { pool, runMigrations } from '../api/src/db.js';

const uniqueEmail = (prefix = 'u') =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}@example.test`;

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');

describe('J2 auth', () => {
  let app: Awaited<ReturnType<typeof buildApp>>;

  beforeAll(async () => {
    await runMigrations();
    app = await buildApp();
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  const register = (body: Record<string, unknown>) =>
    app.inject({ method: 'POST', url: '/auth/register', payload: body });
  const login = (body: Record<string, unknown>) =>
    app.inject({ method: 'POST', url: '/auth/login', payload: body });

  it('register -> 201 {user} without password_hash', async () => {
    const email = uniqueEmail();
    const res = await register({ email, password: 'secret123', name: 'Ada' });
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.user.email).toBe(email);
    expect(body.user.name).toBe('Ada');
    expect(body.user.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(body.user.created_at).toBeTruthy();
    expect(body.user.password_hash).toBeUndefined();
    expect(JSON.stringify(body)).not.toContain('secret123');
  });

  it('duplicate email -> 409 CONFLICT', async () => {
    const email = uniqueEmail();
    expect((await register({ email, password: 'secret123', name: 'A' })).statusCode).toBe(201);
    const res = await register({ email, password: 'secret123', name: 'B' });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toEqual({ error: 'CONFLICT', message: 'Email already registered' });
  });

  it('two parallel registrations with the same email -> 1x201 + 1x409 (X2)', async () => {
    const email = uniqueEmail();
    const [a, b] = await Promise.all([
      register({ email, password: 'secret123', name: 'A' }),
      register({ email, password: 'secret123', name: 'B' }),
    ]);
    expect([a.statusCode, b.statusCode].sort()).toEqual([201, 409]);
  });

  it('email case variants are the same user -> 409 (C1 attack case)', async () => {
    const email = uniqueEmail();
    expect((await register({ email: email.toUpperCase(), password: 'secret123', name: 'A' })).statusCode).toBe(201);
    const res = await register({ email: email.toLowerCase(), password: 'secret123', name: 'B' });
    expect(res.statusCode).toBe(409);
  });

  it('login accepts a different-case email (normalization)', async () => {
    const email = uniqueEmail();
    await register({ email, password: 'secret123', name: 'A' });
    const res = await login({ email: email.toUpperCase(), password: 'secret123' });
    expect(res.statusCode).toBe(200);
    expect(typeof res.json().token).toBe('string');
  });

  it('register validation -> 400 (X19)', async () => {
    const email = uniqueEmail();
    expect((await register({ email, password: 'short', name: 'A' })).statusCode).toBe(400);
    expect((await register({ email, password: 'secret123' })).statusCode).toBe(400);
    expect((await register({ email: 'not-an-email', password: 'secret123', name: 'A' })).statusCode).toBe(400);
    expect((await register({ email, name: 'A' })).statusCode).toBe(400);
  });

  it('unknown extra field on register is ignored (D9)', async () => {
    const res = await register({ email: uniqueEmail(), password: 'secret123', name: 'A', admin: true });
    expect(res.statusCode).toBe(201);
    expect(res.json().user.admin).toBeUndefined();
  });

  it('login -> 200 {token}; token verifies with sub = user id', async () => {
    const email = uniqueEmail();
    const reg = await register({ email, password: 'secret123', name: 'A' });
    const userId = reg.json().user.id as string;
    const res = await login({ email, password: 'secret123' });
    expect(res.statusCode).toBe(200);
    const decoded = (await app.jwt.verify(res.json().token)) as { sub: string };
    expect(decoded.sub).toBe(userId);
  });

  it('wrong password vs wrong email -> identical 401 (X20)', async () => {
    const email = uniqueEmail();
    await register({ email, password: 'secret123', name: 'A' });
    const a = await login({ email, password: 'wrongpass' });
    const b = await login({ email: uniqueEmail(), password: 'secret123' });
    expect(a.statusCode).toBe(401);
    expect(b.statusCode).toBe(401);
    expect(a.json()).toEqual(b.json());
    expect(a.json()).toEqual({ error: 'UNAUTHENTICATED', message: 'Invalid email or password' });
  });

  it('token signed with a wrong secret / alg:none does not verify (X7/X8, unit level)', async () => {
    const h = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: '00000000-0000-4000-8000-000000000000', exp: Math.floor(Date.now() / 1000) + 3600 })}`;
    const wrongSecret = `${h}.${createHmac('sha256', 'wrong-secret').update(h).digest('base64url')}`;
    // app.jwt.verify is synchronous: it throws, it does not reject.
    expect(() => app.jwt.verify(wrongSecret)).toThrow();
    const algNone = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: '00000000-0000-4000-8000-000000000000' })}.`;
    expect(() => app.jwt.verify(algNone)).toThrow();
  });

  it('expired token does not verify', async () => {
    const token = app.jwt.sign({ sub: '00000000-0000-4000-8000-000000000000' }, { expiresIn: '-1s' });
    expect(() => app.jwt.verify(token)).toThrow();
  });
});
