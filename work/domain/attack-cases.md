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
| X10 | Cancel a booking whose class already started | 409 `CANCELLATION_CLOSED` (twist §2: started is now a subset of the closed window, not `CLASS_STARTED`) | Drop the window check | C3 |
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
| X22 | Waitlist rule order: unknown class / started class / spot free / already waitlisted / already booked | 404 / 422 `CLASS_STARTED` / 409 `SPOT_AVAILABLE` / 409 `ALREADY_WAITLISTED` / 409 `ALREADY_BOOKED` (D-T1), each checked in that order | Drop a check or reorder two checks | C3 |
| X23 | Cancel a booking with a 2-person waitlist | Earliest waitlisted user gets a CONFIRMED booking (visible in `GET /bookings`), entry removed, remaining entry now position 1, `confirmed_count` unchanged, no second booking created | Promote outside the transaction / decrement the counter anyway | C2, C3 |
| X24 | Cancel window edges: class starting in 30 min / in 2 h / already started | 409 `CANCELLATION_CLOSED` / 200 `CANCELLED` / 409 `CANCELLATION_CLOSED` | Use the old started-only check | C3 |
| X25 | 10 parallel `POST /classes/:id/waitlist` joins on a full class | 10 × 201, positions exactly 1–10, no duplicates, no 5xx | Assign MAX(position)+1 without the class-row lock | C2 |
| X26 | A waitlisted user tries `POST /classes/:id/book` while the class is full, and a second user tries to book the spot freed by a cancel with a non-empty waitlist | Book → 409 `CLASS_FULL`; the freed spot goes to the promoted waitlisted user, never to the new `/book` call | Skip promotion / let the book win the race | C2, C3 |
| X27 | `GET /classes/:id/waitlist` pagination (`?limit=1&page=2`) and `DELETE /classes/:id/waitlist` by a user not on the list | Page 2 returns the 2nd entry, `total` correct; DELETE by a non-waitlisted user → 404; after DELETE, positions compact to 1, 2, 3… | Skip compaction / skip the owner check | C4, C1 |
