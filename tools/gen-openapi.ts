// Regenerate docs/openapi.json from the running app's swagger plugin.
// Usage: DATABASE_URL=<redacted>
// The plugin only knows the success status and the request schemas from the
// TypeBox route schemas. Everything else (Bearer auth, the flat error shape,
// the per-endpoint error codes) is added here deterministically from
// docs/CONTRACT.md — never by hand — so the shipped spec matches the real API.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildApp } from '../api/src/app.js';
import { pool, runMigrations } from '../api/src/db.js';

type Op = {
  responses?: Record<string, { description: string; content?: unknown }>;
  security?: { bearerAuth: string[] }[];
};

const ERROR_BODY = {
  type: 'object',
  properties: { error: { type: 'string' }, message: { type: 'string' } },
  required: ['error', 'message'],
};

// Error responses per operation, from docs/CONTRACT.md §5.
// [status, code, description]
const ERRORS: Record<string, [number, string, string][]> = {
  'post /auth/register': [
    [400, 'VALIDATION', 'Invalid body (bad email, short password, missing name)'],
    [409, 'CONFLICT', 'Email already registered'],
    [413, 'VALIDATION', 'Body over 10 KB'],
    [415, 'VALIDATION', 'Unsupported media type'],
  ],
  'post /auth/login': [
    [400, 'VALIDATION', 'Invalid body'],
    [401, 'UNAUTHENTICATED', 'Wrong email or password (same error for both)'],
    [413, 'VALIDATION', 'Body over 10 KB'],
    [415, 'VALIDATION', 'Unsupported media type'],
  ],
  'post /classes': [
    [400, 'VALIDATION', 'Invalid body or past starts_at'],
    [401, 'UNAUTHENTICATED', 'Missing or invalid token'],
    [413, 'VALIDATION', 'Body over 10 KB'],
    [415, 'VALIDATION', 'Unsupported media type'],
  ],
  'get /classes': [[400, 'VALIDATION', 'Invalid page, limit or date']],
  'get /classes/{id}': [
    [400, 'VALIDATION', 'Malformed uuid'],
    [404, 'NOT_FOUND', 'Unknown class'],
  ],
  'post /classes/{id}/book': [
    [400, 'VALIDATION', 'Malformed uuid'],
    [401, 'UNAUTHENTICATED', 'Missing or invalid token'],
    [404, 'NOT_FOUND', 'Unknown class'],
    [409, 'CLASS_FULL', 'Class is full'],
    [409, 'ALREADY_BOOKED', 'Already confirmed for this class'],
    [422, 'CLASS_STARTED', 'Class already started'],
  ],
  'get /bookings': [
    [400, 'VALIDATION', 'Invalid page, limit or status'],
    [401, 'UNAUTHENTICATED', 'Missing or invalid token'],
  ],
  'get /bookings/{id}': [
    [400, 'VALIDATION', 'Malformed uuid'],
    [401, 'UNAUTHENTICATED', 'Missing or invalid token'],
    [404, 'NOT_FOUND', 'Unknown booking, or another user’s booking'],
  ],
  'delete /bookings/{id}': [
    [400, 'VALIDATION', 'Malformed uuid'],
    [401, 'UNAUTHENTICATED', 'Missing or invalid token'],
    [404, 'NOT_FOUND', 'Unknown booking, or another user’s booking'],
    [409, 'ALREADY_CANCELLED', 'Booking already cancelled'],
    [409, 'CANCELLATION_CLOSED', 'Within 60 minutes of start, or class already started (twist §2 supersedes CLASS_STARTED for cancel)'],
  ],
  'post /classes/{id}/waitlist': [
    [400, 'VALIDATION', 'Malformed uuid'],
    [401, 'UNAUTHENTICATED', 'Missing or invalid token'],
    [404, 'NOT_FOUND', 'Unknown class'],
    [409, 'SPOT_AVAILABLE', 'A spot is free — book instead of joining'],
    [409, 'ALREADY_WAITLISTED', 'Already on this class’s waitlist'],
    [409, 'ALREADY_BOOKED', 'Already confirmed for this class (D-T1)'],
    [422, 'CLASS_STARTED', 'Class already started'],
  ],
  'get /classes/{id}/waitlist': [
    [400, 'VALIDATION', 'Malformed uuid'],
    [401, 'UNAUTHENTICATED', 'Missing or invalid token'],
    [404, 'NOT_FOUND', 'Unknown class'],
  ],
  'delete /classes/{id}/waitlist': [
    [400, 'VALIDATION', 'Malformed uuid'],
    [401, 'UNAUTHENTICATED', 'Missing or invalid token'],
    [404, 'NOT_FOUND', 'Unknown class, or not on the waitlist'],
  ],
};

// Operations that require a Bearer token (CONTRACT: everything except
// /health, GET /classes, GET /classes/:id and POST /auth/*).
const PROTECTED = new Set([
  'post /classes',
  'post /classes/{id}/book',
  'post /classes/{id}/waitlist',
  'get /classes/{id}/waitlist',
  'delete /classes/{id}/waitlist',
  'get /bookings',
  'get /bookings/{id}',
  'delete /bookings/{id}',
]);

// POSTs that return 201 (the plugin defaults every response to 200 because
// the routes declare no response schemas).
const CREATED = new Set(['post /auth/register', 'post /classes', 'post /classes/{id}/book', 'post /classes/{id}/waitlist']);

async function main(): Promise<void> {
  await runMigrations();
  const app = await buildApp();
  await app.ready();
  // The swagger plugin does not expose an HTTP route (no routePrefix in the
  // app config, and the spec lists no docs endpoint), so read the spec
  // directly from the plugin instead of GET /documentation/json.
  const spec = app.swagger() as {
    paths: Record<string, Record<string, Op>>;
    components?: Record<string, unknown>;
  };
  spec.components = {
    ...(spec.components ?? {}),
    schemas: { ErrorBody: ERROR_BODY },
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    },
  };
  for (const [path, methods] of Object.entries(spec.paths)) {
    for (const [method, op] of Object.entries(methods)) {
      const key = `${method} ${path}`;
      op.responses = op.responses ?? {};
      if (CREATED.has(key) && op.responses['200']) {
        // Move the plugin's default 200 to the real 201, keep error responses.
        op.responses['201'] = { description: 'Created' };
        delete op.responses['200'];
      }
      // Several codes share one status (e.g. two different 409s on book):
      // merge them into one response entry listing every code.
      const byStatus = new Map<number, [string, string][]>();
      for (const [status, code, description] of ERRORS[key] ?? []) {
        const list = byStatus.get(status) ?? [];
        list.push([code, description]);
        byStatus.set(status, list);
      }
      for (const [status, codes] of byStatus) {
        op.responses[String(status)] = {
          description: codes.map(([c, d]) => `${c} — ${d}`).join('; '),
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorBody' } } },
        };
      }
      // 503 SERVICE_UNAVAILABLE on every operation (the DB can be down).
      op.responses['503'] = {
        description: 'SERVICE_UNAVAILABLE — Database unavailable',
        content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorBody' } } },
      };
      if (PROTECTED.has(key)) op.security = [{ bearerAuth: [] }];
    }
  }
  writeFileSync(join(process.cwd(), 'docs', 'openapi.json'), `${JSON.stringify(spec, null, 2)}\n`);
  const pathNames = Object.keys(spec.paths);
  console.log(`wrote docs/openapi.json (${pathNames.length} paths: ${pathNames.join(', ')})`);
  await app.close();
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
