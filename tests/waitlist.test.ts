import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../api/src/app.js';
import { pool, runMigrations } from '../api/src/db.js';

const uniqueEmail = (prefix = 'u') =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}@example.test`;

describe('TW1 waitlist', () => {
  let app: Awaited<ReturnType<typeof buildApp>>;

  beforeAll(async () => {
    await runMigrations();
    app = await buildApp();
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  const makeUser = async (): Promise<{ token: string; userId: string }> => {
    const email = uniqueEmail('wl');
    const res = await app.inject({ method: 'POST', url: '/auth/register', payload: { email, password: 'secret123', name: 'W' } });
    const userId = res.json().user.id as string;
    return { token: app.jwt.sign({ sub: userId }, { expiresIn: '24h' }), userId };
  };

  const makeClass = async (token: string, capacity: number, startsAt = '2028-09-01T09:00:00.000Z') => {
    const res = await app.inject({
      method: 'POST',
      url: '/classes',
      payload: { title: 'Waitlisted', capacity, starts_at: startsAt, duration_minutes: 60, price_cents: 100 },
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(201);
    return res.json().id as string;
  };

  const book = (classId: string, token: string) =>
    app.inject({ method: 'POST', url: `/classes/${classId}/book`, headers: { authorization: `Bearer ${token}` } });

  const join = (classId: string, token?: string) =>
    app.inject({
      method: 'POST',
      url: `/classes/${classId}/waitlist`,
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });

  const list = (classId: string, token?: string, query = '') =>
    app.inject({
      method: 'GET',
      url: `/classes/${classId}/waitlist${query}`,
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });

  const leave = (classId: string, token?: string) =>
    app.inject({
      method: 'DELETE',
      url: `/classes/${classId}/waitlist`,
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });

  /** Fill a class to capacity with fresh users; returns their tokens. */
  const fillClass = async (classId: string, capacity: number) => {
    const tokens: string[] = [];
    for (let i = 0; i < capacity; i++) {
      const u = await makeUser();
      const res = await book(classId, u.token);
      expect(res.statusCode).toBe(201);
      tokens.push(u.token);
    }
    return tokens;
  };

  it('join a full class -> 201 with positions 1, 2, 3 in join order', async () => {
    const owner = await makeUser();
    const classId = await makeClass(owner.token, 1);
    await fillClass(classId, 1);
    const a = await makeUser();
    const b = await makeUser();
    const c = await makeUser();
    const r1 = await join(classId, a.token);
    expect(r1.statusCode).toBe(201);
    expect(r1.json().entry).toMatchObject({ user_id: a.userId, class_id: classId, position: 1 });
    expect(r1.json().entry.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(typeof r1.json().entry.created_at).toBe('string');
    expect((await join(classId, b.token)).json().entry.position).toBe(2);
    expect((await join(classId, c.token)).json().entry.position).toBe(3);
  });

  it('join when a spot is free -> 409 SPOT_AVAILABLE', async () => {
    const owner = await makeUser();
    const classId = await makeClass(owner.token, 2);
    const u = await makeUser();
    const res = await join(classId, u.token);
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ error: 'SPOT_AVAILABLE' });
  });

  it('join an unknown class -> 404; malformed uuid -> 400; no token -> 401', async () => {
    const u = await makeUser();
    const missing = await join('00000000-0000-0000-0000-000000000000', u.token);
    expect(missing.statusCode).toBe(404);
    expect(missing.json()).toMatchObject({ error: 'NOT_FOUND' });
    const bad = await join('not-a-uuid', u.token);
    expect(bad.statusCode).toBe(400);
    expect(bad.json()).toMatchObject({ error: 'VALIDATION' });
    const owner = await makeUser();
    const classId = await makeClass(owner.token, 1);
    await fillClass(classId, 1);
    const anon = await join(classId);
    expect(anon.statusCode).toBe(401);
    expect(anon.json()).toMatchObject({ error: 'UNAUTHENTICATED' });
  });

  it('join a started class -> 422 CLASS_STARTED', async () => {
    const owner = await makeUser();
    const classId = await makeClass(owner.token, 1);
    await pool.query("UPDATE classes SET starts_at = now() - interval '1 hour' WHERE id = $1", [classId]);
    const u = await makeUser();
    const res = await join(classId, u.token);
    expect(res.statusCode).toBe(422);
    expect(res.json()).toMatchObject({ error: 'CLASS_STARTED' });
  });

  it('join twice -> 409 ALREADY_WAITLISTED', async () => {
    const owner = await makeUser();
    const classId = await makeClass(owner.token, 1);
    await fillClass(classId, 1);
    const u = await makeUser();
    expect((await join(classId, u.token)).statusCode).toBe(201);
    const res = await join(classId, u.token);
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ error: 'ALREADY_WAITLISTED' });
  });

  it('join with a CONFIRMED booking -> 409 ALREADY_BOOKED (D-T1)', async () => {
    const owner = await makeUser();
    const classId = await makeClass(owner.token, 1);
    const booked = await makeUser();
    expect((await book(classId, booked.token)).statusCode).toBe(201);
    const res = await join(classId, booked.token);
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ error: 'ALREADY_BOOKED' });
  });

  it('rule order: a free spot beats ALREADY_BOOKED and ALREADY_WAITLISTED', async () => {
    // (a) user holds a CONFIRMED booking but a spot is free -> SPOT_AVAILABLE, not ALREADY_BOOKED.
    const owner = await makeUser();
    const classId = await makeClass(owner.token, 2);
    const booked = await makeUser();
    expect((await book(classId, booked.token)).statusCode).toBe(201);
    const r1 = await join(classId, booked.token);
    expect(r1.statusCode).toBe(409);
    expect(r1.json()).toMatchObject({ error: 'SPOT_AVAILABLE' });
    // (b) user is on the waitlist but a spot is free -> SPOT_AVAILABLE, not ALREADY_WAITLISTED.
    // State set up directly in SQL: the API cannot produce it (a join needs a full class).
    const classId2 = await makeClass(owner.token, 2);
    const waiter = await makeUser();
    await pool.query('INSERT INTO waitlist (user_id, class_id, position) VALUES ($1, $2, 1)', [waiter.userId, classId2]);
    const r2 = await join(classId2, waiter.token);
    expect(r2.statusCode).toBe(409);
    expect(r2.json()).toMatchObject({ error: 'SPOT_AVAILABLE' });
  });

  it('GET waitlist -> position asc, paginated; unknown class 404; no token 401', async () => {
    const owner = await makeUser();
    const classId = await makeClass(owner.token, 1);
    await fillClass(classId, 1);
    const users = [await makeUser(), await makeUser(), await makeUser()];
    for (const u of users) expect((await join(classId, u.token)).statusCode).toBe(201);
    const all = await list(classId, owner.token);
    expect(all.statusCode).toBe(200);
    expect(all.json()).toMatchObject({ page: 1, limit: 20, total: 3 });
    expect(all.json().items.map((e: any) => e.position)).toEqual([1, 2, 3]);
    expect(all.json().items.map((e: any) => e.user_id)).toEqual(users.map((u) => u.userId));
    const page2 = await list(classId, owner.token, '?limit=1&page=2');
    expect(page2.json()).toMatchObject({ page: 2, limit: 1, total: 3 });
    expect(page2.json().items).toHaveLength(1);
    expect(page2.json().items[0].position).toBe(2);
    const missing = await list('00000000-0000-0000-0000-000000000000', owner.token);
    expect(missing.statusCode).toBe(404);
    const anon = await list(classId);
    expect(anon.statusCode).toBe(401);
  });

  it('DELETE waitlist -> 200, positions compact; second delete -> 404', async () => {
    const owner = await makeUser();
    const classId = await makeClass(owner.token, 1);
    await fillClass(classId, 1);
    const users = [await makeUser(), await makeUser(), await makeUser()];
    for (const u of users) expect((await join(classId, u.token)).statusCode).toBe(201);
    // Remove the middle entry (position 2); the remaining two must become 1, 2.
    const removed = await leave(classId, users[1].token);
    expect(removed.statusCode).toBe(200);
    expect(removed.json().entry).toMatchObject({ user_id: users[1].userId, position: 2 });
    const after = await list(classId, owner.token);
    expect(after.json().items.map((e: any) => e.position)).toEqual([1, 2]);
    expect(after.json().items.map((e: any) => e.user_id)).toEqual([users[0].userId, users[2].userId]);
    expect((await leave(classId, users[1].token)).statusCode).toBe(404);
    const stranger = await makeUser();
    expect((await leave(classId, stranger.token)).statusCode).toBe(404);
    expect((await leave('00000000-0000-0000-0000-000000000000', users[0].token)).statusCode).toBe(404);
    expect((await leave(classId)).statusCode).toBe(401);
  });

  it('10 parallel joins on a full class -> 10x201, positions exactly 1-10 (X25)', async () => {
    const owner = await makeUser();
    const classId = await makeClass(owner.token, 1);
    await fillClass(classId, 1);
    const users = [];
    for (let i = 0; i < 10; i++) users.push(await makeUser());
    const results = await Promise.all(users.map((u) => join(classId, u.token)));
    expect(results.map((r) => r.statusCode)).toEqual(Array(10).fill(201));
    expect(results.some((r) => r.statusCode >= 500)).toBe(false);
    const positions = results.map((r) => r.json().entry.position).sort((a, b) => a - b);
    expect(positions).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    const after = await list(classId, owner.token, '?limit=100');
    expect(after.json().total).toBe(10);
  });
});
