import { createHmac } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../api/src/app.js';
import { pool, runMigrations } from '../api/src/db.js';

const uniqueEmail = (prefix = 'u') =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}@example.test`;

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');

const badToken = () => {
  const h = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: '00000000-0000-4000-8000-000000000000', exp: Math.floor(Date.now() / 1000) + 3600 })}`;
  return `${h}.${createHmac('sha256', 'wrong-secret').update(h).digest('base64url')}`;
};

describe('J6 edge', () => {
  let app: Awaited<ReturnType<typeof buildApp>>;
  let token: string;
  let classId: string;
  // A random day in 2028 isolates this file's classes from other runs sharing the test DB.
  const day = `2028-${String(1 + Math.floor(Math.random() * 12)).padStart(2, '0')}-${String(1 + Math.floor(Math.random() * 28)).padStart(2, '0')}`;

  beforeAll(async () => {
    await runMigrations();
    app = await buildApp();
    const email = uniqueEmail('edge');
    await app.inject({ method: 'POST', url: '/auth/register', payload: { email, password: 'secret123', name: 'E' } });
    const login = await app.inject({ method: 'POST', url: '/auth/login', payload: { email, password: 'secret123' } });
    token = login.json().token as string;
    const cls = await app.inject({
      method: 'POST',
      url: '/classes',
      payload: { title: 'Edge class', capacity: 5, starts_at: `${day}T09:00:00.000Z`, duration_minutes: 60, price_cents: 0 },
      headers: { authorization: `Bearer ${token}` },
    });
    classId = cls.json().id as string;
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  // NOTE: `token` is assigned in beforeAll, so the header must be built per call —
  // a const built at describe time would freeze `Bearer undefined` (same bug as J3).
  const auth = () => ({ authorization: `Bearer ${token}` });
  const badAuth = { authorization: `Bearer ${badToken()}` };
  const validBody = {
    title: 'Edge',
    capacity: 5,
    starts_at: `${day}T10:00:00.000Z`,
    duration_minutes: 60,
    price_cents: 0,
  };

  it('X11 malformed uuid in the path -> 400 VALIDATION on every :id route', async () => {
    expect((await app.inject({ method: 'GET', url: '/classes/not-a-uuid' })).statusCode).toBe(400);
    const book = await app.inject({ method: 'POST', url: '/classes/not-a-uuid/book', headers: auth() });
    expect(book.statusCode).toBe(400);
    expect(book.json().error).toBe('VALIDATION');
    const get = await app.inject({ method: 'GET', url: '/bookings/not-a-uuid', headers: auth() });
    expect(get.statusCode).toBe(400);
    const del = await app.inject({ method: 'DELETE', url: '/bookings/not-a-uuid', headers: auth() });
    expect(del.statusCode).toBe(400);
  });

  it('X14 unknown route, with and without a token -> 404 flat JSON (no global auth)', async () => {
    for (const method of ['GET', 'POST', 'DELETE'] as const) {
      for (const headers of [{}, auth()]) {
        const res = await app.inject({ method, url: '/__framework_probe_no_such_route__', headers });
        expect(res.statusCode, `${method} ${JSON.stringify(headers)}`).toBe(404);
        expect(res.json()).toEqual({ error: 'NOT_FOUND', message: 'Not found' });
        expect(res.headers['content-type']).toMatch(/application\/json/);
      }
    }
  });

  it('X15 wrong Content-Type (text/plain with a JSON body) -> 415; without a token -> 401', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/classes',
      payload: JSON.stringify(validBody),
      headers: { ...auth(), 'content-type': 'text/plain' },
    });
    expect(res.statusCode).toBe(415);
    expect(res.json().error).toBe('VALIDATION');
    const noToken = await app.inject({
      method: 'POST',
      url: '/classes',
      payload: JSON.stringify(validBody),
      headers: { 'content-type': 'text/plain' },
    });
    expect(noToken.statusCode).toBe(401);
  });

  it('X16 oversize body (> 10 KB) -> 413 with a token; 401 without one (D8)', async () => {
    const big = 'A'.repeat(50_000);
    const res = await app.inject({
      method: 'POST',
      url: '/classes',
      payload: big,
      headers: { ...auth(), 'content-type': 'application/json' },
    });
    expect(res.statusCode).toBe(413);
    expect(res.json().error).toBe('VALIDATION');
    const noToken = await app.inject({
      method: 'POST',
      url: '/classes',
      payload: big,
      headers: { 'content-type': 'application/json' },
    });
    expect(noToken.statusCode).toBe(401);
  });

  it('X17 NUL byte in a string field -> 400 VALIDATION, data unchanged', async () => {
    const before = (await app.inject({ method: 'GET', url: `/classes?date=${day}` })).json().total as number;
    const res = await app.inject({
      method: 'POST',
      url: '/classes',
      payload: { ...validBody, title: 'A\u0000B' },
      headers: auth(),
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toBe('VALIDATION');
    const after = (await app.inject({ method: 'GET', url: `/classes?date=${day}` })).json().total as number;
    expect(after).toBe(before);
  });

  it('X18 15,000-char id -> 400 (spec: malformed uuid -> 400; the attack-case 404 is recorded as a harness finding, D-23)', async () => {
    const longId = 'a'.repeat(15000);
    const pub = await app.inject({ method: 'GET', url: `/classes/${longId}` });
    expect(pub.statusCode).toBe(400);
    expect(pub.json().error).toBe('VALIDATION');
    const authed = await app.inject({ method: 'GET', url: `/bookings/${longId}`, headers: auth() });
    expect(authed.statusCode).toBe(400);
    const noToken = await app.inject({ method: 'GET', url: `/bookings/${longId}` });
    expect(noToken.statusCode).toBe(401);
  });

  it('error order: auth beats validation (bad token + bad body -> 401; no token + bad body -> 401)', async () => {
    const noToken = await app.inject({ method: 'POST', url: '/classes', payload: { capacity: 0 }, headers: {} });
    expect(noToken.statusCode).toBe(401);
    const bad = await app.inject({ method: 'POST', url: '/classes', payload: { capacity: 0 }, headers: badAuth });
    expect(bad.statusCode).toBe(401);
    const getBad = await app.inject({ method: 'GET', url: '/bookings/not-a-uuid', headers: badAuth });
    expect(getBad.statusCode).toBe(401);
    const bookBad = await app.inject({ method: 'POST', url: '/classes/not-a-uuid/book', headers: badAuth });
    expect(bookBad.statusCode).toBe(401);
  });

  it('error order: oversize body + bad token -> 413 (D-19)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/classes',
      payload: 'A'.repeat(50_000),
      headers: { ...badAuth, 'content-type': 'application/json' },
    });
    expect(res.statusCode).toBe(413);
  });
});
