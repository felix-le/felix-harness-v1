# Contract

Approved at G1 (and G2 for twist changes). Source of truth for maker and breaker tests.

Error body for every error: `{ "error": { "code": "<code>", "message": "<text>" } }`.
Check order: 401 → 400 → 404 → 422.

## Endpoints
| Method | Path | Auth | Request | Success | Errors (status → code) |
|---|---|---|---|---|---|

## Ambiguities resolved
| Id | Question | Decision | Gate |
|---|---|---|---|
