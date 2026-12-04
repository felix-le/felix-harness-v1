# Domain pack — attack cases (planner, step 2; revised at step 3 per architect review)

| Id | Case | Expected | Temporary break (guard proof) | Card |
|---|---|---|---|---|
| X1 | 50 parallel `POST /classes/:id/book` on the last seat of a capacity-1 class | Exactly 1 × 201, 49 × 409 `CLASS_FULL`, final `confirmed_count` = 1 | Replace the conditional write with read-then-write | C2 |
| X2 | 2 parallel registrations with the same email | 1 × 201, 1 × 409 `CONFLICT` | Drop the UNIQUE constraint on `users.email` | C1, C2 |
| X3 | Same user books the same class twice | First 201, second 409 `ALREADY_BOOKED` | Drop the partial unique index | C2, C3 |
| X4 | Cancel the same booking twice | First 200 `CANCELLED`, second 409 `ALREADY_CANCELLED` | Allow the transition from CANCELLED | C3 |
| X5 | Cancel another user's booking | 404 (same as unknown, never 403) | Drop the owner filter | C1 |
| X6 | Get another user's booking | 404 (same as unknown, never 403) | Drop the owner filter | C1 |
| X7 | No token / bad token / expired token on every protected route | 401 every time | Skip the auth hook | C1 |
| X8 | `alg: none` token, token signed with another secret | 401 | Accept unsigned tokens | C1 |
| X9 | Book a class that already started | 422 `CLASS_STARTED` | Drop the starts_at check | C3 |
| X10 | Cancel a booking whose class already started | 409 `CLASS_STARTED` | Drop the starts_at check | C3 |
| X11 | Malformed uuid in the path (`/classes/not-a-uuid`) | 400 `VALIDATION` | Pass the raw string to the DB | C4 |
| X12 | `?limit=0`, `?limit=-1`, `?limit=1000`, `?limit=abc` | 400, 400, 200 with items capped at 100, 400 | Remove the cap / validation | C4 |
| X13 | `?page=99999` on a short list | 200 with `items: []`, correct `total` | n/a | C4 |
| X14 | Unknown route, with and without a token | 404 with the flat error shape, JSON body | Let Fastify's default 404 leak | C1 |
| X15 | Wrong Content-Type (`text/plain` with a JSON body) | 415 | Accept any content type | C1 |
| X16 | Oversize body (> 10 KB) | 413; without a token, 401 wins (D8) | Remove the body limit | C1 |
| X17 | NUL byte (`\u0000`) in a string field | 400 `VALIDATION`, data unchanged | Pass through to Postgres (error 22021) | C1 |
| X18 | 15,000-char id in the path | 404 (or 431 above Node's header limit — information, not a failure) | n/a | C4 |
| X19 | Register with password of 7 chars / missing name / bad email | 400 each | Drop the validation rules | C1 |
| X20 | Login with wrong password vs wrong email | 401 with the identical error and message in both cases | Return different messages | C1 |
| X21 | `POST /classes` with `starts_at` in the past | 400 `VALIDATION`, no class created | Drop the future check | C3 |
