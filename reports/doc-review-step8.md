# Doc-review — step 8, round 1 (19:35 ET, Gemini `gemini-flash-latest`)

Raw output: `work/raw/gemini-doc-review-step8.txt`. The reviewer checked README, CONTRACT (first 60 lines), TIMELINE, METRICS (top table), TRACEABILITY, BEYOND-SPEC, HARNESS §4b, checks.md and the OpenAPI operation list against each other and against the run record.

Verdict: **PASS WITH FINDINGS** — 7 findings, 6 applied, 1 declined with reason. Round 2 below re-verifies the fixes.

## Findings and dispositions

| # | Finding | Level | Disposition |
|---|---|---|---|
| 1 | README G3 row still has the `<pass>/<fail>/<skipped>` placeholder | should-fix | APPLIED: row now reads "Maker suite 62/0/0 @ab84ba0; framework kit 11/6 (documented, spec wins); tag `submission` — filled after G3" |
| 2 | Walkthrough step 5 runs `?limit=5` but the comment asserts `"limit":20` | should-fix | APPLIED: comment now says `"limit":5` (matches the real output `"page":1,"limit":5,"total":1`) |
| 3 | `{booking}` in CONTRACT/README/TRACEABILITY vs the flat booking object the API actually returns | should-fix | APPLIED + new decision D-28: spec `{booking}` (§4.5, §4.8) is the spec §2 booking entity returned FLAT. CONTRACT rows 17/22/23, README API table + walkthrough step 8 comment, TRACEABILITY R6/R9 now state the flat shape explicitly. Evidence: `api/src/routes/book.ts` (flat object literal), `api/src/routes/bookings.ts:47,117`, `tests/book.test.ts:55-60` (flat field assertions), walkthrough outputs 19:28 ET |
| 4 | METRICS says 2 real defects fixed; HARNESS §4b lists a 3rd (X15 `text/plain` → 415, fixed in-job in J6) | should-fix | APPLIED: METRICS now says 3 real defects fixed (F1, D-24, X15) |
| 5 | README waitlist DELETE cell says `Bearer; uuid` while CONTRACT says `Bearer \| —` | suggestion | DECLINED: the `uuid` denotes the path parameter, and every `:id` row in the README table uses the same notation (`GET /classes/:id` "none; uuid", `GET /bookings/:id` "Bearer; uuid"). Changing one row would make the table inconsistent; no body is implied. |
| 6 | README live-status SHA (`78fe028`) lags the latest green run (`@ab84ba0`, 19:31 ET) | suggestion | APPLIED: live status now `ab84ba0` (step 8 docs round 1 done) |
| 7 | METRICS still carries the template instruction HTML comment | suggestion | APPLIED: comment deleted |

## Missed (reviewer's own list)

- Docker `docker compose up` and the db-stop test could not be verified (containers cannot run on this VM) — known, recorded in README Honest limits.
- Live HTTP wire check for the `POST /classes/:id/book` response structure — covered instead by the walkthrough outputs (flat) + maker test assertions (finding 3).
- G3 load benchmark and p95 verification — pending G3.

## Round 2 (verification)

Re-ran the reviewer on the fixed excerpts only (small prompt). Raw output: `work/raw/gemini-doc-review-step8-r2.txt`.

- Verdict: **PASS** — all 6 fixes CONFIRMED; the declined item 5 is a reasonable decline (consistent `:id` notation). No further findings. Doc-review is CLOSED (2 rounds used, the max).
