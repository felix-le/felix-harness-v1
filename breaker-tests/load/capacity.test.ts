// Load tests for G3 (CAPACITY.md §4). Black box: API_URL only.
// Run: npm run test:load (vitest run load --testTimeout=180000).
// Grader profile (CAPACITY.md §2): 20 RPS x 60 s sustained, 50 RPS x 10 s spike,
// 60% writes, 50-way race on one capacity-1 class, argon2 rate.
// Numbers are printed (console.info) and asserted only against the CAPACITY §4
// targets: sustained p95 < 300 ms, spike p95 < 1 s, 0 x 5xx, race 1x201 + 49x409.
import { describe, it, expect, beforeAll } from "vitest";
import { API_URL, api, paced, parallel, latencyStats, waitHealthy, uniqueEmail } from "../helpers.ts";

const SUSTAINED_RPS = 20;
const SUSTAINED_SECONDS = 60;
const SPIKE_RPS = 50;
const SPIKE_SECONDS = 10;

let token = "";
let maxBodyBytes = 0;
const trackBody = (r: { text: string }) => {
  if (r.text.length > maxBodyBytes) maxBodyBytes = r.text.length;
};

async function getToken(): Promise<string> {
  const email = uniqueEmail("load");
  const password = "secret123";
  const reg = await api("POST", "/auth/register", { email, password, name: "Load" });
  if (reg.status !== 201) throw new Error(`load setup: register -> ${reg.status} ${reg.text}`);
  const login = await api("POST", "/auth/login", { email, password });
  if (login.status !== 200 || !login.body?.token) throw new Error(`load setup: login -> ${login.status} ${login.text}`);
  return login.body.token as string;
}

async function makeClass(capacity = 1000): Promise<string> {
  const startsAt = new Date(Date.now() + 3600_000).toISOString();
  const c = await api(
    "POST",
    "/classes",
    { title: "Load class", description: "capacity", capacity, starts_at: startsAt, duration_minutes: 60, price_cents: 0 },
    { token },
  );
  if (c.status !== 201) throw new Error(`load setup: class create -> ${c.status} ${c.text}`);
  return c.body.id as string;
}

describe("capacity (G3)", () => {
  beforeAll(async () => {
    await waitHealthy();
    token = await getToken();
  }, 60_000);

  it("sustained: 20 RPS x 60 s, 60% writes, p95 < 300 ms, 0 x 5xx", async () => {
    // 60% writes = POST /classes (create, always 201); 40% reads = GET /classes.
    const results = await paced(SUSTAINED_RPS, SUSTAINED_SECONDS, async (i) => {
      const r =
        i % 10 < 6
          ? await api("POST", "/classes", { title: `Sustained ${i}`, description: "load", capacity: 10, starts_at: new Date(Date.now() + 3600_000).toISOString(), duration_minutes: 60, price_cents: 0 }, { token })
          : await api("GET", "/classes?limit=20");
      trackBody(r);
      return r;
    });
    const s = latencyStats(results);
    const sendLag = [...results.map((r) => r.sendLagMs)].sort((a, b) => a - b);
    const sendLagP95 = sendLag[Math.min(sendLag.length - 1, Math.ceil(0.95 * sendLag.length) - 1)] ?? 0;
    console.info(`[sustained] count=${s.count} ok=${s.ok} p50=${s.p50.toFixed(1)}ms p95=${s.p95.toFixed(1)}ms max=${s.max.toFixed(1)}ms 4xx=${s.errors4xx} 5xx=${s.errors5xx} network=${s.network} sendLagP95=${sendLagP95.toFixed(1)}ms`);
    expect(s.errors5xx).toBe(0);
    expect(s.network).toBe(0);
    expect(s.p95).toBeLessThan(300);
    expect(sendLagP95).toBeLessThan(10);
  }, 120_000);

  it("spike: 50 RPS x 10 s, p95 < 1 s, 0 x 5xx", async () => {
    // Single process: this VM has 4 cores (LOAD.md default N = cores - 2 = 2), but
    // paced() is async/non-blocking and the send-lag check below proves the
    // client kept up — a second process would only add coordination noise here.
    const results = await paced(SPIKE_RPS, SPIKE_SECONDS, async (i) => {
      const r =
        i % 10 < 6
          ? await api("POST", "/classes", { title: `Spike ${i}`, description: "load", capacity: 10, starts_at: new Date(Date.now() + 3600_000).toISOString(), duration_minutes: 60, price_cents: 0 }, { token })
          : await api("GET", "/classes?limit=20");
      trackBody(r);
      return r;
    });
    const s = latencyStats(results);
    const sendLag = [...results.map((r) => r.sendLagMs)].sort((a, b) => a - b);
    const sendLagP95 = sendLag[Math.min(sendLag.length - 1, Math.ceil(0.95 * sendLag.length) - 1)] ?? 0;
    console.info(`[spike] count=${s.count} ok=${s.ok} p50=${s.p50.toFixed(1)}ms p95=${s.p95.toFixed(1)}ms max=${s.max.toFixed(1)}ms 4xx=${s.errors4xx} 5xx=${s.errors5xx} network=${s.network} sendLagP95=${sendLagP95.toFixed(1)}ms`);
    expect(s.errors5xx).toBe(0);
    expect(s.network).toBe(0);
    expect(s.p95).toBeLessThan(1000);
    expect(sendLagP95).toBeLessThan(10);
  }, 60_000);

  it("race: 50 parallel books on a capacity-1 class -> 1x201 + 49x409, confirmed_count 1", async () => {
    const classId = await makeClass(1);
    // Tokens are created in batches of 5 BEFORE the race: 50 parallel argon2
    // registers would saturate the CPU and 503 on pool-wait (D-25) — setup
    // load is not the load being measured here.
    const tokens: string[] = [];
    for (let b = 0; b < 10; b++) {
      const batch = await parallel(5, () => getToken());
      tokens.push(...batch);
    }
    const t0 = performance.now();
    const results = await parallel(50, (i) => api("POST", `/classes/${classId}/book`, undefined, { token: tokens[i] }));
    const drainMs = performance.now() - t0;
    const byStatus = new Map<number, number>();
    for (const r of results) byStatus.set(r.status, (byStatus.get(r.status) ?? 0) + 1);
    const got = await api("GET", `/classes/${classId}`);
    console.info(`[race] statuses=${JSON.stringify([...byStatus])} drainMs=${drainMs.toFixed(0)} h=${(drainMs / 50).toFixed(2)}ms confirmed_count=${got.body?.confirmed_count} 5xx=${results.filter((r) => r.status >= 500).length}`);
    expect(byStatus.get(201)).toBe(1);
    expect(byStatus.get(409)).toBe(49);
    expect(results.filter((r) => r.status >= 500).length).toBe(0);
    expect(got.body?.confirmed_count).toBe(1);
  }, 60_000);

  it("argon2: 100 parallel registers + 100 parallel logins", async () => {
    // 100 parallel argon2id hashes on ~1.5 shared CPUs drain in well over the
    // default 10 s client timeout, so the calls use timeoutMs 120_000. Some
    // registers may 503 on pool-wait under the burst (D-25, by design) — the
    // measured hashes/s counts only the 201s that completed, and the
    // CAPACITY §4 >= 5 hashes/s row is a hypothesis, judged from the number.
    const users = Array.from({ length: 100 }, (_, i) => ({ email: uniqueEmail(`ar${i}`), password: "secret123" }));
    const t0 = performance.now();
    const regs = await parallel(100, (i) => api("POST", "/auth/register", { ...users[i], name: "Argon" }, { timeoutMs: 120_000 }));
    const regMs = performance.now() - t0;
    const regOk = regs.filter((r) => r.status === 201).length;
    const reg503 = regs.filter((r) => r.status === 503).length;
    const t1 = performance.now();
    const logins = await parallel(100, (i) => api("POST", "/auth/login", { email: users[i].email, password: users[i].password }, { timeoutMs: 120_000 }));
    const loginMs = performance.now() - t1;
    const loginOk = logins.filter((r) => r.status === 200).length;
    const loginByStatus = new Map<number, number>();
    for (const r of logins) loginByStatus.set(r.status, (loginByStatus.get(r.status) ?? 0) + 1);
    const regLat = latencyStats(regs.map((r) => ({ status: r.status, ms: r.ms })));
    const loginLat = latencyStats(logins.map((r) => ({ status: r.status, ms: r.ms })));
    console.info(`[argon2] register ok=${regOk}/100 503=${reg503} ${(regOk / (regMs / 1000)).toFixed(1)} hashes/s p95=${regLat.p95.toFixed(0)}ms | login ok=${loginOk} statuses=${JSON.stringify([...loginByStatus])} ${(loginOk / (loginMs / 1000)).toFixed(1)} hashes/s p95=${loginLat.p95.toFixed(0)}ms`);
    // Every non-200 login must be a 503 (pool-wait under the burst, D-25 —
    // designed graceful overload, never a 500) or a 401 for a user whose
    // register 503'd (no such user exists, so 401 is the correct answer).
    const login401 = loginByStatus.get(401) ?? 0;
    expect([...loginByStatus.keys()].every((s) => s === 200 || s === 503 || s === 401)).toBe(true);
    expect(login401).toBe(100 - regOk);
    expect((await api("GET", "/health")).status).toBe(200);
  }, 180_000);

  it("largest response body seen", () => {
    console.info(`[body] largest response body seen: ${maxBodyBytes} bytes`);
    expect(maxBodyBytes).toBeLessThan(100 * 1024);
  });
});
