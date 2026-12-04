import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import argon2 from 'argon2';
import { buildApp } from '../api/src/app.js';
import { pool, runMigrations } from '../api/src/db.js';

const uniqueEmail = (prefix = 'u') =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}@example.test`;

describe('J4 book', () => {
  let app: Awaited<ReturnType<typeof buildApp>>;

  beforeAll(async () => {
    await runMigrations();
    app = await buildApp();
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  /** A user with a minted token (login flow itself is covered by J2). */
  const makeUser = async (): Promise<{ token: string; userId: string }> => {
    const email = uniqueEmail('bk');
    const res = await app.inject({ method: 'POST', url: '/auth/register', payload: { email, password: 'secret123', name: 'B' } });
    const userId = res.json().user.id as string;
    const token = app.jwt.sign({ sub: userId }, { expiresIn: '24h' });
    return { token, userId };
  };

  const makeClass = async (token: string, capacity: number, startsAt = '2028-08-01T09:00:00.000Z') => {
    const res = await app.inject({
      method: 'POST',
      url: '/classes',
      payload: { title: 'Bookable', capacity, starts_at: startsAt, duration_minutes: 60, price_cents: 100 },
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(201);
    return res.json().id as string;
  };

  const book = (classId: string, token?: string) =>
    app.inject({
      method: 'POST',
      url: `/classes/${classId}/book`,
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });

  it('book -> 201 with the booking', async () => {
    const { token, userId } = await makeUser();
    const classId = await makeClass(token, 2);
    const res = await book(classId, token);
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.status).toBe('CONFIRMED');
    expect(body.user_id).toBe(userId);
    expect(body.class_id).toBe(classId);
    expect(body.id).toMatch(/^[0-9a-f-]{36}$/);
    // F1: the booking entity carries cancelled_at (null unless cancelled).
    expect(body.cancelled_at).toBeNull();
  });

  it('book without a token -> 401', async () => {
    const { token } = await makeUser();
    const classId = await makeClass(token, 2);
    expect((await book(classId)).statusCode).toBe(401);
  });

  it('book unknown class -> 404; malformed id -> 400', async () => {
    const { token } = await makeUser();
    const missing = await book('00000000-0000-4000-8000-000000000000', token);
    expect(missing.statusCode).toBe(404);
    expect(missing.json().error).toBe('NOT_FOUND');
    const bad = await book('not-a-uuid', token);
    expect(bad.statusCode).toBe(400);
    expect(bad.json().error).toBe('VALIDATION');
  });

  it('second book by the same user -> 409 ALREADY_BOOKED (class not full)', async () => {
    const { token } = await makeUser();
    const classId = await makeClass(token, 2);
    expect((await book(classId, token)).statusCode).toBe(201);
    const res = await book(classId, token);
    expect(res.statusCode).toBe(409);
    expect(res.json().error).toBe('ALREADY_BOOKED');
  });

  it('book a full class -> 409 CLASS_FULL', async () => {
    const a = await makeUser();
    const b = await makeUser();
    const classId = await makeClass(a.token, 1);
    expect((await book(classId, a.token)).statusCode).toBe(201);
    const res = await book(classId, b.token);
    expect(res.statusCode).toBe(409);
    expect(res.json().error).toBe('CLASS_FULL');
  });

  it('full beats already-booked: same user re-books a full class -> CLASS_FULL (spec rule order)', async () => {
    const { token } = await makeUser();
    const classId = await makeClass(token, 1);
    expect((await book(classId, token)).statusCode).toBe(201);
    const res = await book(classId, token);
    expect(res.statusCode).toBe(409);
    expect(res.json().error).toBe('CLASS_FULL');
  });

  it('book a started class -> 422 CLASS_STARTED', async () => {
    const { token } = await makeUser();
    const classId = await makeClass(token, 2);
    await pool.query("UPDATE classes SET starts_at = now() - interval '1 hour' WHERE id = $1", [classId]);
    const res = await book(classId, token);
    expect(res.statusCode).toBe(422);
    expect(res.json().error).toBe('CLASS_STARTED');
  });

  it('X1 race: 50 parallel books for the last seat of a capacity-1 class -> exactly 1x201 + 49x409 CLASS_FULL, confirmed_count = 1', async () => {
    // Users inserted directly with one shared hash (login flow is covered by J2);
    // tokens are minted in-process so the race measures the book transaction only.
    const hash = await argon2.hash('secret123');
    const tokens: string[] = [];
    for (let i = 0; i < 50; i++) {
      const email = uniqueEmail('race');
      const ins = await pool.query(
        'INSERT INTO users (email, password_hash, name) VALUES ($1, $2, $3) RETURNING id',
        [email, hash, 'Racer'],
      );
      tokens.push(app.jwt.sign({ sub: ins.rows[0].id }, { expiresIn: '24h' }));
    }
    const classId = await makeClass(tokens[0], 1);
    const results = await Promise.all(tokens.map((t) => book(classId, t)));
    const byStatus = new Map<number, number>();
    const codes = new Map<string, number>();
    for (const r of results) {
      byStatus.set(r.statusCode, (byStatus.get(r.statusCode) ?? 0) + 1);
      codes.set(r.json().error ?? 'ok', (codes.get(r.json().error ?? 'ok') ?? 0) + 1);
    }
    expect(byStatus.get(201)).toBe(1);
    expect(byStatus.get(409)).toBe(49);
    expect(codes.get('CLASS_FULL')).toBe(49);
    expect([...byStatus.keys()].every((s) => s < 500)).toBe(true);
    const cls = await app.inject({ method: 'GET', url: `/classes/${classId}` });
    expect(cls.json().confirmed_count).toBe(1);
    expect(cls.json().spots_left).toBe(0);
    const count = await pool.query("SELECT COUNT(*)::int AS n FROM bookings WHERE class_id = $1 AND status = 'CONFIRMED'", [classId]);
    expect(count.rows[0].n).toBe(1);
  }, 60_000);
});
