import { createHmac } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../api/src/app.js';
import { pool, runMigrations } from '../api/src/db.js';

const uniqueEmail = (prefix = 'u') =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}@example.test`;

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');

const futureAt = (date: string, time: string) => `${date}T${time}:00.000Z`;

describe('J3 classes', () => {
  let app: Awaited<ReturnType<typeof buildApp>>;
  let token: string;
  // A random day in 2028 isolates this file's classes from other runs sharing
  // the same test DB (vitest does not clean the DB between runs).
  const day = `2028-${String(1 + Math.floor(Math.random() * 12)).padStart(2, '0')}-${String(1 + Math.floor(Math.random() * 28)).padStart(2, '0')}`;
  const nextDay = new Date(`${day}T00:00:00Z`);
  nextDay.setUTCDate(nextDay.getUTCDate() + 1);
  const otherDay = nextDay.toISOString().slice(0, 10);

  beforeAll(async () => {
    await runMigrations();
    app = await buildApp();
    const email = uniqueEmail('cls');
    await app.inject({ method: 'POST', url: '/auth/register', payload: { email, password: 'secret123', name: 'T' } });
    const login = await app.inject({ method: 'POST', url: '/auth/login', payload: { email, password: 'secret123' } });
    token = login.json().token as string;
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  // NOTE: `token` is assigned in beforeAll, so the header must be built per call —
  // a const built at describe time would freeze `Bearer undefined`.
  const authHeaders = () => ({ authorization: `Bearer ${token}` });
  const create = (body: Record<string, unknown>, headers: Record<string, string> | null = null) =>
    app.inject({ method: 'POST', url: '/classes', payload: body, headers: headers ?? authHeaders() });
  const validBody = (over: Record<string, unknown> = {}) => ({
    title: 'Morning Yoga',
    description: 'Gentle flow',
    capacity: 10,
    starts_at: futureAt('2028-06-15', '09:00'),
    duration_minutes: 60,
    price_cents: 1500,
    ...over,
  });

  it('create -> 201 with the class (confirmed_count 0)', async () => {
    const res = await create(validBody());
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.title).toBe('Morning Yoga');
    expect(body.capacity).toBe(10);
    expect(body.confirmed_count).toBe(0);
    expect(typeof body.price_cents).toBe('number');
    expect(body.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('create without a token -> 401; wrong-secret / alg:none token -> 401 (X7/X8, HTTP level)', async () => {
    expect((await create(validBody(), {})).statusCode).toBe(401);
    const h = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: '00000000-0000-4000-8000-000000000000', exp: Math.floor(Date.now() / 1000) + 3600 })}`;
    const wrong = `${h}.${createHmac('sha256', 'wrong-secret').update(h).digest('base64url')}`;
    expect((await create(validBody(), { authorization: `Bearer ${wrong}` })).statusCode).toBe(401);
    const algNone = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: '00000000-0000-4000-8000-000000000000' })}.`;
    expect((await create(validBody(), { authorization: `Bearer ${algNone}` })).statusCode).toBe(401);
  });

  it('create validation -> 400', async () => {
    expect((await create(validBody({ title: undefined }))).statusCode).toBe(400);
    expect((await create(validBody({ capacity: 0 }))).statusCode).toBe(400);
    expect((await create(validBody({ capacity: 2147483648 }))).statusCode).toBe(400);
    expect((await create(validBody({ duration_minutes: 14 }))).statusCode).toBe(400);
    expect((await create(validBody({ duration_minutes: 181 }))).statusCode).toBe(400);
    expect((await create(validBody({ price_cents: -1 }))).statusCode).toBe(400);
    expect((await create(validBody({ price_cents: 9007199254740992 }))).statusCode).toBe(400);
    expect((await create(validBody({ starts_at: 'not-a-date' }))).statusCode).toBe(400);
  });

  it('create with past starts_at -> 400 (X21)', async () => {
    const res = await create(validBody({ starts_at: '2020-01-01T09:00:00.000Z' }));
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toBe('VALIDATION');
  });

  it('list is public; pagination + sort + date filter (isolated to a random 2028 day)', async () => {
    const before = (await app.inject({ method: 'GET', url: `/classes?date=${day}` })).json().total as number;
    const beforeOther = (await app.inject({ method: 'GET', url: `/classes?date=${otherDay}` })).json().total as number;
    for (const t of ['08:00', '10:00', '12:00']) {
      const res = await create(validBody({ title: `Class ${t}`, starts_at: futureAt(day, t) }));
      expect(res.statusCode).toBe(201);
    }
    const list = await app.inject({ method: 'GET', url: `/classes?date=${day}&page=1&limit=2` });
    expect(list.statusCode).toBe(200);
    const body = list.json();
    expect(body.total).toBe(before + 3);
    expect(body.page).toBe(1);
    expect(body.limit).toBe(2);
    expect(body.items).toHaveLength(2);
    expect(body.items[0].title).toBe('Class 08:00');
    expect(body.items[1].title).toBe('Class 10:00');
    const page2 = await app.inject({ method: 'GET', url: `/classes?date=${day}&page=2&limit=2` });
    expect(page2.json().items).toHaveLength(1);
    expect(page2.json().items[0].title).toBe('Class 12:00');
    const other = await app.inject({ method: 'GET', url: `/classes?date=${otherDay}` });
    expect(other.json().total).toBe(beforeOther);
    expect(other.json().items.map((c: any) => c.title)).not.toContain('Class 08:00');
  });

  it('limit above 100 clamps to 100 (D5/D-15)', async () => {
    const res = await app.inject({ method: 'GET', url: '/classes?date=2028-06-15&limit=1000' });
    expect(res.statusCode).toBe(200);
    expect(res.json().limit).toBe(100);
  });

  it('invalid page/limit/date -> 400', async () => {
    for (const q of ['page=0', 'page=abc', 'page=1.5', 'limit=0', 'limit=abc', 'date=15-06-2028', 'date=2028-02-30', 'date=tomorrow']) {
      const res = await app.inject({ method: 'GET', url: `/classes?${q}` });
      expect(res.statusCode, q).toBe(400);
    }
  });

  it('get -> 200 with confirmed_count 0 and spots_left = capacity; public', async () => {
    const created = await create(validBody({ capacity: 7 }));
    const id = created.json().id as string;
    const res = await app.inject({ method: 'GET', url: `/classes/${id}` });
    expect(res.statusCode).toBe(200);
    expect(res.json().confirmed_count).toBe(0);
    expect(res.json().spots_left).toBe(7);
  });

  it('get unknown uuid -> 404; malformed uuid -> 400', async () => {
    expect((await app.inject({ method: 'GET', url: '/classes/00000000-0000-4000-8000-000000000000' })).statusCode).toBe(404);
    const bad = await app.inject({ method: 'GET', url: '/classes/not-a-uuid' });
    expect(bad.statusCode).toBe(400);
    expect(bad.json().error).toBe('VALIDATION');
  });
});
