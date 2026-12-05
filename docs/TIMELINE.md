# Timeline

Times are ET, copied from `work/logs/20261204-1719_2.0.0_s1.md` and `git log` (never typed).

| Time | Step | Result (DONE / FAIL) | Evidence |
|---|---|---|---|
| 17:18 | Preflight | DONE | `work/logs/20261204-1718_preflight.md` — READY (native-run deviation), hook selftest 11/11 PASS |
| 17:21–17:28 | G1 design gate | DONE | `work/gates/gate-G1.md` — PASS, 1 challenge, 0 escalations |
| 17:29–17:34 | J1 scaffold (T1) | DONE | `f6ab6f4` — compose files, Fastify app, migrations runner, `/health` |
| 17:34–17:38 | J2 auth (T1) | DONE | `e4a9bd6` — register/login, argon2id, JWT 24h; 13 tests |
| 17:38–17:41 | J3 classes (T1) | DONE | `4b71291` — create/list/get, pagination, `spots_left`; 22 tests |
| 17:48–17:52 | J4 book (T1) | DONE | `7feeec1` — atomic conditional write; race X1: 1×201 + 49×409 `CLASS_FULL`; 30 tests |
| 17:56–18:00 | J5 bookings (T1) | DONE | `1a1d9b2` — list/get/cancel, ownership 404; 37 tests |
| 18:09–18:15 | J6 framework/edge (T1) | DONE | `e06f3f5` — edge cases X11/X14–X18, content-type 415 fix; 45 tests |
| 18:24–18:35 | J7 openapi + docs (T2) | DONE | `546904e` — `docs/openapi.json` (8 paths, 10 ops), README API table |
| 18:35–18:40 | Fix F1 cancelled_at | DONE | `60c74a8` — doc-review found `cancelled_at` missing (spec §2/§4.8); migration 005; 46/46 |
| 18:56–19:15 | Twist 1 + G2 | DONE | `work/gates/gate-G2.md` — G2 PASS 19:06, 0 escalations; TW1 `47d072f` + TW2 `643d2f8`; 62/62 |
| 19:19–19:20 | Fix D-24 PROFILE dup | DONE | `78fe028` — kit files never collected (two `PROFILE` declarations); stale `= null` deleted |
| 19:22–19:24 | Step 7 full break | DONE | `work/breaks/break-step7.md` — maker 62/62; kit 11/17 (4 known + D-25 + D-26 flake) |
| 19:28–19:42 | Step 8 docs | DONE | OpenAPI regenerated (9 paths, 13 ops); README walkthrough run for real; doc-review round 2 PASS; check-layout step8 FAIL on 1 item (D-29) |
| 19:44–20:02 | G3 submit | DONE | `work/gates/gate-G3.md` — SUBMIT; maker 62/62 + load 5/5 on `88016bc`; layout exceptions D-29/D-30/D-32/D-33 documented |
