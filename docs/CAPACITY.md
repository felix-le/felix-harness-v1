# Capacity assumptions and proof

The spec gives no traffic numbers except the 50-way race and the p95 targets. We estimated them, derived the config from that estimate, then measured the running app against it. Sections 1–3 (business scale, grader profile, derived config) are written by the planner before any code (approved at G1). In section 4 the planner fills the Assumed column at G1; the test-breaker fills only Measured and Verdict, with `ran` numbers. The load generator runs on the same machine as the app, so measured throughput is a lower bound. Planner and breaker are different agents, so nobody grades their own estimate.

These are back-of-the-envelope estimates, not production sizing. Where a number is a guess it says `hypothesis`; the measured column is what we trust.

## 1. Business scale (the product story)
What real users would need if this were a seed-stage product.

| # | Input | Value | Why |
|---|---|---|---|
| B1 | Registered users | 1,000 (hypothesis) | One gym chain's early members |
| B2 | Daily active users (DAU) | 200 (hypothesis) | 20% of registered, daily |
| B3 | Actions per user per day (writes) | 5 (hypothesis) | A few bookings/cancels per active user |

```
Requests/day = B2 × B3                  = 1,000
Average QPS  = Requests/day / 100,000 s = 0.01   (a day ≈ 86,400 s, rounded)
Peak QPS     = 2 × average              = 0.02
```
Conclusion: real-user load is tiny; the grader's load test is the real constraint, so we size for that.

## 2. Grader load profile (what we size for; assumed: the spec is silent)
| # | Input | Value | Why | Source |
|---|---|---|---|---|
| I1 | Concurrent virtual users | 50 | The spec's race test fires 50 parallel requests; sustained load is assumed at 20 VUs | default |
| I2 | Sustained arrival rate × duration | 20 RPS × 60 s | Assumed grader soak; well above business peak | default |
| I3 | Spike rate × duration | 50 RPS × 10 s | Matches the race size; short burst | default |
| I4 | Write share (state-changing requests) | 60% | Book-heavy hidden tests (book/cancel/register) | default |
| I5 | Race test (separate burst on one record) | 50 parallel `POST /classes/:id/book` on the last seat | Spec §7, exact numbers | spec |

```
Total requests  = sustained + spike                   = 1,200 + 500 = 1,700
Peak write RPS  = spike RPS × I4                      = 50 × 0.6 = 30
Closed-model check = VUs / peak RPS                   = 50 / 30 ≈ 1.7 s   max time per request before the grader self-throttles
DB connections  = peak RPS × (query time + lock wait) = 30 × (0.005 + 0.0005) ≈ 0.17   (Little's law: L = λ × W; W = time a connection is held: query + lock wait, not pool wait)
Hot-row hold    h = round trips × RTT + commit        = ≈ 0.5 ms   (hypothesis until measured; run-1 implied ≈ 0.5 ms on a fast dev machine)
Hot-row ceiling = 1 / h                               = ≈ 2,000   writes/s on one row
Race burst      = burst size × h                      = 50 × 0.5 ms = 25 ms   time for the last write; pool held meanwhile
Rows after run  = ≈ 1,700 writes                     Storage ≈ 1,700 × ~500 B ≈ 1 MB   (rows × row size)
Business peak vs grader peak = 30 / 0.02 = 1,500×
```

## 2b. Resources (derived from §1 and §2)
| Resource | Business tier (per day / per year) | Grader run | Arithmetic |
|---|---|---|---|
| Storage: rows written | 1,000/day · 365k/year | ~1,700 rows | writes × rows per write |
| Storage: bytes | ~0.5 MB/day · ~180 MB/year | ~1 MB | rows × row size (data + index) |
| Bandwidth in | ~0.2 KB/s avg | ~15 KB/s at spike | RPS × avg request size (~300 B) |
| Bandwidth out | ~0.5 KB/s avg | ~50 KB/s at spike | RPS × avg response size (~1 KB, lists capped at 100) |
| DB connections | < 1 | < 1 (pool 20) | Little's law, §2 |
| CPU-heavy calls (password hashing) | ~200 logins/day | 100 parallel registers/logins in the argon2 probe | logins/s × hash time ÷ threads; also the registration burst at test start |
| argon2 throughput | ~5 hashes/s (hypothesis: argon2id default params ≈ 200–400 ms per hash per core; this VM has 1.5 shared cores) | 100 parallel registers/logins in the argon2 probe | hashes/s = cores ÷ hash time; measured at step 7 |
| Memory | ~150 MB | ~200 MB | process + pool + working set |

## 2c. Typical latency per hop (not percentiles; the gap to the p95 target is room for queueing)
| Hop | Budget | Note |
|---|---|---|
| Network (local) | 1 ms | Same machine (native run) / same compose network |
| HTTP parse + validation | 1 ms | JSON Schema, small bodies |
| Auth (JWT verify) | 1 ms | HS256 verify, no DB hit (user existence not re-checked per request) |
| DB query / transaction | 5 ms | One indexed query or one conditional write |
| Lock wait on a hot row | 0.5 ms | h, §2 |
| Serialise response | 1 ms | Small JSON |
| **Total (typical)** | **~10 ms** | well below the §4 p95 target (300 ms) |

## 2d. Topology and load balancing
- Today: one API instance + one PostgreSQL 16 node (native on this VM; compose on the event machine). No load balancer: the grader's load is far below one node's ceiling.
- What limits first: the hot row on a contended class (one conditional write at a time), then argon2 CPU on a registration burst.
- Scale path: stateless API + JWT → N replicas behind a load balancer; total pool N × pool ≤ Postgres `max_connections`; then DB: read replicas, partition by account.

## 2e. Trade-offs (each one decided by the numbers above)
| Decision | Option A | Option B | Chosen | Why (cite §1–2d) | Cost we accept | We would switch when |
|---|---|---|---|---|---|---|
| Scaling | Vertical (one bigger node) | Horizontal (replicas + load balancer) | A | Grader peak 30 RPS vs one-node ceiling ~2,000 writes/s (§2) | None at this scale | Sustained RPS > 1,000 |
| Data store | SQL (ACID) | NoSQL | A | Atomic capacity check needs a conditional write (§2, C2) | Schema changes cost a migration | Unstructured data dominates |
| Concurrency control | Pessimistic (conditional write) | Optimistic (version + retry) | A | One conditional `UPDATE … WHERE … RETURNING` is exact and retry-free (§2) | Writers serialise on the hot row (25 ms per 50-burst) | Contention across many rows, not one |
| Under failure | Fail closed (error, never wrong) | Stay available (maybe stale) | A | A wrong booking is worse than a 503 (§6) | Brief 503s under DB loss | Read-heavy product with stale tolerance |
| Cache | None | Redis / in-memory | A | All reads are one indexed query (~5 ms, §2c) | No cache to invalidate | Read RPS > 1,000 |
| Processing | Synchronous | Queue + worker | A | Every write answers in the same request (spec) | Slow requests hold a connection (pool wait 5 s → 503) | Writes need > 1 s of work |
| Isolation level | READ COMMITTED + row locks | SERIALIZABLE | A | The conditional write is exact under READ COMMITTED (§2) | None for this shape | Multi-row transfers appear |
| Read scaling | Single DB | Read replicas | A | One node handles the load (§2b) | None | Read RPS > 1,000 |
| List endpoints | Spec shape (pagination) | Bare array | A (spec) | Spec fixes page/limit shape (R4, R7) | None | Spec changes |
| Idempotency | None | `Idempotency-Key` | A | Spec does not ask; duplicate book is a 409 by rule (R6) | Double-submit retries 409 instead of replaying | Spec asks for keys |
| Durability | One volume | Backups / WAL archive / standby | A | One-day rehearsal; RPO/RTO not graded | A lost node loses the day's test data | Real product |
| Password hashing cost | Strong (slow) | Fast | A | argon2id default params; ~100 parallel hashes measured at step 7 | Login p95 rises under a registration burst | Login p95 > 300 ms sustained |

## 3. Derived config
This section is the **one source** for the body limit and every server timeout; `SCAFFOLD.md` §5 only points here and keeps fallbacks (body 10 KB, `requestTimeout` 30 s, `headersTimeout` 15 s, stall timer 5 s). The maker copies these values into `config.ts`.

| Setting | Value | Derived from |
|---|---|---|
| DB pool | 20 | DB connections in §2 (~0.17 needed), with headroom |
| Pool wait → 503 | 5 s | > worst lock wait (race burst 25 ms), so a stuck pool fails fast |
| `statement_timeout` | 5 s | >> single-query time (~5 ms, §2c) |
| Locking | Conditional `UPDATE … WHERE … RETURNING`, no `FOR UPDATE` on the book path | Hot-row hold time, race burst drain vs pool wait |
| Body limit (`bodyLimit`, above → 413) | 10 KB | Largest real request in the contract (~300 B) × headroom (fallback 10 KB) |
| `requestTimeout` / `connectionTimeout` | 30 s | > pool wait + `statement_timeout`, so the app answers 503 before Node cuts the socket (fallback 30 s) |
| `headersTimeout` | 15 s | Headers are < 2 KB and arrive in one local round trip (~1 ms, §2c); 15 s is 4 orders of magnitude of headroom (fallback 15 s) |
| Body stall timer (`drainStallMs`) | 5 s | Legit bodies are ≤ 10 KB and arrive in < 100 ms locally (§2c); 5 s bounds a stalled body at 50× the legit time (fallback 5 s) |
| `lock_timeout` | 4 s | Below `statement_timeout` (fallback 4 s) |

## 4. Proof: assumed vs measured (`ran` only)
| Check | Assumed | Measured | Test | Verdict |
|---|---|---|---|---|
| Peak RPS sustained, no errors | 20 RPS | | | |
| p95 latency, sustained | < 300 ms | | | |
| p95 latency, spike | < 1 s | | | |
| 5xx errors | 0 | | | |
| Race burst on one record: invariants hold, done < 5 s, 0 5xx | 50 parallel, 1×201 + 49×409 | | | |
| Rows / DB size after one load run (fresh DB, before vs after; if not measurable, delete this row, never INCONCLUSIVE + PASS) | ~1,700 rows / ~1 MB | | | |
| Largest response body seen | < 100 KB (lists capped at 100) | | | |
| Global invariant query after the run | holds | | | |
| Server alive after the run (`/health` 200) | yes | | | |
| CPU of `api` / `db` at the spike | n/a native run (no containers; host CPU recorded instead) | | | |
| Client send lag (from `paced()`) | < 10 ms | | | |
| argon2 hashes per second (100 parallel registers, 100 parallel logins; hashes/s and p95) | ≥ 5 hashes/s (hypothesis) | | | |
| Hot-row hold time h (measured directly: race burst drain time ÷ writes) | ≈ 0.5 ms | | | |

Machine: Muse VM, Node v24.22.1, PostgreSQL 16.15 native, client on the same machine · Date: 2026-12-04 · Command: (filled by the breaker at step 7)

## 5. Limits
What breaks first if the load is higher than assumed, and what we would change next. Include durability (RPO/RTO) and idempotency for a real product.

- First to break: the hot row on a contended class (ceiling ≈ 2,000 writes/s at h ≈ 0.5 ms); next: argon2 CPU on a registration burst; then the DB connection pool (20) under sustained > 1,000 RPS.
- Durability: one PostgreSQL node, no backups / WAL archive / standby in this run. RPO = the day's test data if the node is lost; RTO = reinstall + restore from the repo (migrations re-run, data re-created by tests). Acceptable for a one-day rehearsal, not for a real product.
- Idempotency: none (spec does not ask). A retried book returns 409 `ALREADY_BOOKED` instead of the original 201; the client must treat 409 as "already booked".

Note on terms: CAP applies to replicated systems during a network partition. With one Postgres node, the honest name for our choice is *fail closed*; CAP becomes relevant on the scale path, once replicas exist.
