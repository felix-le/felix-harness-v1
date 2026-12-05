import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../api/src/app.js';
import { pool, runMigrations } from '../api/src/db.js';

const uniqueEmail = (prefix = 'u') =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}@example.test`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('J5 bookings', () => {
  let app: Awaited<ReturnType<typeof buildApp>>;

  beforeAll(async () => {
    await runMigrations();
    app = await buildApp();
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  const makeUser = async () => {
    const email = uniqueEmail('bk5');
    const res = await app.inject({ method: 'POST', url: '/auth/register', payload: { email, password: 'secret123', name: 'B' } });
    const userId = res.json().user.id as string;
    return { token: app.jwt.sign({ sub: userId }, { expiresIn: '24h' }), userId };
  };

  const makeClass = async (token: string, capacity = 2, startsAt = '2028-09-01T09:00:00.000Z') => {
    const res = await app.inject({
      method: 'POST',
      url: '/classes',
      payload: { title: 'Bookable', capacity, starts_at: startsAt, duration_minutes: 60, price_cents: 100 },
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(201);
    return res.json().id as string;
  };

  const book = async (classId: string, token: string) => {
    const res = await app.inject({
      method: 'POST',
      url: `/classes/${classId}/book`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(201);
    return res.json().id as string;
  };

  const cancel = (bookingId: string, token?: string) =>
    app.inject({
      method: 'DELETE',
      url: `/bookings/${bookingId}`,
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });

  it('list shows only my bookings, newest first (X3)', async () => {
    const a = await makeUser();
    const b = await makeUser();
    const c1 = await makeClass(a.token);
    const c2 = await makeClass(a.token, 2, '2028-09-01T11:00:00.000Z');
    const bk1 = await book(c1, a.token);
    await sleep(10);
    const bk2 = await book(c2, a.token);
    await book(c1, b.token);
    const res = await app.inject({ method: 'GET', url: '/bookings', headers: { authorization: `Bearer ${a.token}` } });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.total).toBe(2);
    expect(body.items).toHaveLength(2);
    expect(body.items[0].id).toBe(bk2);
    expect(body.items[1].id).toBe(bk1);
    expect(body.items.every((x: any) => x.user_id === a.userId)).toBe(true);
  });

  it('list pagination + status filter; bad status -> 400 (D4)', async () => {
    const a = await makeUser();
    const c1 = await makeClass(a.token);
    const c2 = await makeClass(a.token, 2, '2028-09-01T11:00:00.000Z');
    const bk1 = await book(c1, a.token);
    await sleep(10);
    await book(c2, a.token);
    const cancelled = await cancel(bk1, a.token);
    expect(cancelled.statusCode).toBe(200);
    const auth = { authorization: `Bearer ${a.token}` };
    const all = await app.inject({ method: 'GET', url: '/bookings', headers: auth });
    expect(all.json().total).toBe(2);
    const conf = await app.inject({ method: 'GET', url: '/bookings?status=CONFIRMED', headers: auth });
    expect(conf.json().total).toBe(1);
    const canc = await app.inject({ method: 'GET', url: '/bookings?status=CANCELLED', headers: auth });
    expect(canc.json().total).toBe(1);
    expect(canc.json().items[0].id).toBe(bk1);
    const page1 = await app.inject({ method: 'GET', url: '/bookings?page=1&limit=1', headers: auth });
    expect(page1.json().items).toHaveLength(1);
    expect(page1.json().total).toBe(2);
    const page2 = await app.inject({ method: 'GET', url: '/bookings?page=2&limit=1', headers: auth });
    expect(page2.json().items).toHaveLength(1);
    expect(page2.json().items[0].id).not.toBe(page1.json().items[0].id);
    expect((await app.inject({ method: 'GET', url: '/bookings?status=BOGUS', headers: auth })).statusCode).toBe(400);
    expect((await app.inject({ method: 'GET', url: '/bookings?page=0', headers: auth })).statusCode).toBe(400);
    expect((await app.inject({ method: 'GET', url: '/bookings' })).statusCode).toBe(401);
  });

  it('get own -> 200; other user\'s -> 404, never 403 (X4)', async () => {
    const a = await makeUser();
    const b = await makeUser();
    const classId = await makeClass(a.token);
    const bk = await book(classId, a.token);
    const own = await app.inject({ method: 'GET', url: `/bookings/${bk}`, headers: { authorization: `Bearer ${a.token}` } });
    expect(own.statusCode).toBe(200);
    expect(own.json().id).toBe(bk);
    const other = await app.inject({ method: 'GET', url: `/bookings/${bk}`, headers: { authorization: `Bearer ${b.token}` } });
    expect(other.statusCode).toBe(404);
    expect(other.json().error).toBe('NOT_FOUND');
    expect((await app.inject({ method: 'GET', url: '/bookings/00000000-0000-4000-8000-000000000000', headers: { authorization: `Bearer ${a.token}` } })).statusCode).toBe(404);
    const bad = await app.inject({ method: 'GET', url: '/bookings/not-a-uuid', headers: { authorization: `Bearer ${a.token}` } });
    expect(bad.statusCode).toBe(400);
    expect((await app.inject({ method: 'GET', url: `/bookings/${bk}` })).statusCode).toBe(401);
  });

  it('cancel -> 200 CANCELLED, frees the spot; cancel again -> 409 ALREADY_CANCELLED', async () => {
    const a = await makeUser();
    const classId = await makeClass(a.token, 1);
    const bk = await book(classId, a.token);
    const before = await app.inject({ method: 'GET', url: `/classes/${classId}` });
    expect(before.json().confirmed_count).toBe(1);
    const res = await cancel(bk, a.token);
    expect(res.statusCode).toBe(200);
    expect(res.json().status).toBe('CANCELLED');
    // F1: cancelled_at is set on cancel (spec §4.8).
    expect(res.json().cancelled_at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
    const after = await app.inject({ method: 'GET', url: `/classes/${classId}` });
    expect(after.json().confirmed_count).toBe(0);
    expect(after.json().spots_left).toBe(1);
    const again = await cancel(bk, a.token);
    expect(again.statusCode).toBe(409);
    expect(again.json().error).toBe('ALREADY_CANCELLED');
  });

  it('confirmed booking shows cancelled_at null (F1)', async () => {
    const a = await makeUser();
    const classId = await makeClass(a.token);
    const bk = await book(classId, a.token);
    const get = await app.inject({
      method: 'GET',
      url: `/bookings/${bk}`,
      headers: { authorization: `Bearer ${a.token}` },
    });
    expect(get.statusCode).toBe(200);
    expect(get.json().status).toBe('CONFIRMED');
    expect(get.json().cancelled_at).toBeNull();
    const list = await app.inject({
      method: 'GET',
      url: '/bookings',
      headers: { authorization: `Bearer ${a.token}` },
    });
    const item = list.json().items.find((b: any) => b.id === bk);
    expect(item.cancelled_at).toBeNull();
  });

  it('cancel another user\'s booking -> 404 (X5); unknown -> 404; malformed -> 400; no token -> 401', async () => {
    const a = await makeUser();
    const b = await makeUser();
    const classId = await makeClass(a.token);
    const bk = await book(classId, a.token);
    const other = await cancel(bk, b.token);
    expect(other.statusCode).toBe(404);
    expect(other.json().error).toBe('NOT_FOUND');
    expect((await cancel('00000000-0000-4000-8000-000000000000', a.token)).statusCode).toBe(404);
    const bad = await cancel('not-a-uuid', a.token);
    expect(bad.statusCode).toBe(400);
    expect((await cancel(bk)).statusCode).toBe(401);
  });

  it('cancel a started class -> 409 CANCELLATION_CLOSED (B1/X10: twist supersedes CLASS_STARTED)', async () => {
    const a = await makeUser();
    const classId = await makeClass(a.token);
    const bk = await book(classId, a.token);
    await pool.query("UPDATE classes SET starts_at = now() - interval '1 hour' WHERE id = $1", [classId]);
    const res = await cancel(bk, a.token);
    expect(res.statusCode).toBe(409);
    expect(res.json().error).toBe('CANCELLATION_CLOSED');
  });

  it('cancel frees the spot: another user can book after (X6); same user can re-book after cancelling', async () => {
    const a = await makeUser();
    const b = await makeUser();
    const classId = await makeClass(a.token, 1);
    const bkA = await book(classId, a.token);
    const full = await app.inject({ method: 'POST', url: `/classes/${classId}/book`, headers: { authorization: `Bearer ${b.token}` } });
    expect(full.statusCode).toBe(409);
    expect((await cancel(bkA, a.token)).statusCode).toBe(200);
    const rebook = await app.inject({ method: 'POST', url: `/classes/${classId}/book`, headers: { authorization: `Bearer ${b.token}` } });
    expect(rebook.statusCode).toBe(201);
    const bkB = rebook.json().id as string;
    expect((await cancel(bkB, b.token)).statusCode).toBe(200);
    const again = await app.inject({ method: 'POST', url: `/classes/${classId}/book`, headers: { authorization: `Bearer ${a.token}` } });
    expect(again.statusCode).toBe(201);
  });

  // ---- Twist 1 (TW2): cancellation window + auto-promotion ----

  const soon = (mins: number) => new Date(Date.now() + mins * 60_000).toISOString();

  const joinWaitlist = (classId: string, token: string) =>
    app.inject({ method: 'POST', url: `/classes/${classId}/waitlist`, headers: { authorization: `Bearer ${token}` } });

  const listWaitlist = async (classId: string, token: string) => {
    const res = await app.inject({ method: 'GET', url: `/classes/${classId}/waitlist`, headers: { authorization: `Bearer ${token}` } });
    expect(res.statusCode).toBe(200);
    return res.json();
  };

  const myBookingFor = async (token: string, classId: string) => {
    const res = await app.inject({ method: 'GET', url: '/bookings', headers: { authorization: `Bearer ${token}` } });
    expect(res.statusCode).toBe(200);
    return res.json().items.find((b: any) => b.class_id === classId);
  };

  it('cancel within 60 min of start -> 409 CANCELLATION_CLOSED (X24)', async () => {
    const a = await makeUser();
    const classId = await makeClass(a.token, 1, soon(30));
    const bk = await book(classId, a.token);
    const res = await cancel(bk, a.token);
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ error: 'CANCELLATION_CLOSED' });
    // The booking is still CONFIRMED: the failed cancel changed nothing.
    const kept = await myBookingFor(a.token, classId);
    expect(kept.status).toBe('CONFIRMED');
  });

  it('cancel 2 h before start -> 200 (X24)', async () => {
    const a = await makeUser();
    const classId = await makeClass(a.token, 1, soon(120));
    const bk = await book(classId, a.token);
    const res = await cancel(bk, a.token);
    expect(res.statusCode).toBe(200);
    expect(res.json().status).toBe('CANCELLED');
  });

  it('already-cancelled beats the window: second cancel -> ALREADY_CANCELLED', async () => {
    const a = await makeUser();
    const classId = await makeClass(a.token, 1, soon(120));
    const bk = await book(classId, a.token);
    expect((await cancel(bk, a.token)).statusCode).toBe(200);
    // Move the class inside the window; the re-cancel must still report the state first.
    await pool.query("UPDATE classes SET starts_at = now() + interval '30 minutes' WHERE id = $1", [classId]);
    const res = await cancel(bk, a.token);
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ error: 'ALREADY_CANCELLED' });
  });

  it('cancel promotes the earliest waitlisted user; counter unchanged (X23)', async () => {
    const a = await makeUser();
    const b = await makeUser();
    const c = await makeUser();
    const classId = await makeClass(a.token, 1);
    const bkA = await book(classId, a.token);
    expect((await joinWaitlist(classId, b.token)).statusCode).toBe(201);
    expect((await joinWaitlist(classId, c.token)).statusCode).toBe(201);
    const res = await cancel(bkA, a.token);
    expect(res.statusCode).toBe(200);
    // B now holds a CONFIRMED booking for the class (promotion is the only way in).
    const bkB = await myBookingFor(b.token, classId);
    expect(bkB).toBeDefined();
    expect(bkB.status).toBe('CONFIRMED');
    // The waitlist now holds only C, compacted to position 1.
    const wl = await listWaitlist(classId, a.token);
    expect(wl.total).toBe(1);
    expect(wl.items[0]).toMatchObject({ user_id: c.userId, position: 1 });
    // One out, one in: the counter never moved and the class is still full.
    const cls = await app.inject({ method: 'GET', url: `/classes/${classId}` });
    expect(cls.json()).toMatchObject({ confirmed_count: 1, spots_left: 0 });
  });

  it('promotion chains: cancelling the promoted booking promotes the next (X23)', async () => {
    const a = await makeUser();
    const b = await makeUser();
    const c = await makeUser();
    const classId = await makeClass(a.token, 1);
    const bkA = await book(classId, a.token);
    await joinWaitlist(classId, b.token);
    await joinWaitlist(classId, c.token);
    expect((await cancel(bkA, a.token)).statusCode).toBe(200);
    const bkB = await myBookingFor(b.token, classId);
    expect(bkB.status).toBe('CONFIRMED');
    expect((await cancel(bkB.id, b.token)).statusCode).toBe(200);
    const bkC = await myBookingFor(c.token, classId);
    expect(bkC.status).toBe('CONFIRMED');
    const wl = await listWaitlist(classId, a.token);
    expect(wl.total).toBe(0);
    const cls = await app.inject({ method: 'GET', url: `/classes/${classId}` });
    expect(cls.json()).toMatchObject({ confirmed_count: 1, spots_left: 0 });
  });

  it('a direct book cannot steal a freed spot while the waitlist is non-empty (X26)', async () => {
    const a = await makeUser();
    const b = await makeUser();
    const d = await makeUser();
    const classId = await makeClass(a.token, 1);
    const bkA = await book(classId, a.token);
    expect((await joinWaitlist(classId, b.token)).statusCode).toBe(201);
    expect((await cancel(bkA, a.token)).statusCode).toBe(200);
    // The freed spot went to B, not to a new /book call.
    const steal = await app.inject({ method: 'POST', url: `/classes/${classId}/book`, headers: { authorization: `Bearer ${d.token}` } });
    expect(steal.statusCode).toBe(409);
    expect(steal.json()).toMatchObject({ error: 'CLASS_FULL' });
    const bkB = await myBookingFor(b.token, classId);
    expect(bkB.status).toBe('CONFIRMED');
  });
});
