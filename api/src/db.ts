import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Pool, types, type PoolClient } from 'pg';
import { config } from './config.js';
import { unavailable } from './errors.js';

// BIGINT (int8) parses to a JS number (inputs are capped at 2^53-1 by schema,
// so no precision is lost). Without this, pg returns BIGINT as a string.
types.setTypeParser(types.builtins.INT8, (value: string) => parseInt(value, 10));

export const pool = new Pool({
  connectionString: config.databaseUrl,
  max: config.poolMax,
  connectionTimeoutMillis: config.poolWaitMs,
});

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Run fn inside a transaction. Deadlock (40P01) is retried up to 3 times. */
export async function withTx<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  let client: PoolClient;
  try {
    client = await pool.connect();
  } catch {
    throw unavailable();
  }
  try {
    for (let attempt = 0; ; attempt++) {
      try {
        await client.query('BEGIN');
        await client.query(`SET LOCAL statement_timeout = ${config.statementTimeoutMs}`);
        await client.query(`SET LOCAL lock_timeout = ${config.lockTimeoutMs}`);
        const result = await fn(client);
        await client.query('COMMIT');
        return result;
      } catch (err: any) {
        await client.query('ROLLBACK').catch(() => undefined);
        // A normal conflict between requests (two bookings for one slot) is a 409
        // or a retried write, never a 5xx — the caller maps it; only a genuine
        // deadlock is retried here.
        if (err?.code === '40P01' && attempt < 3) {
          await sleep(10 * (attempt + 1) + Math.floor(Math.random() * 10));
          continue;
        }
        throw err;
      }
    }
  } finally {
    client.release();
  }
}

const MIGRATION_LOCK_KEY = 20261204;

/** Run pending SQL migrations in order, under a Postgres advisory lock. */
export async function runMigrations(): Promise<void> {
  // Migrations live at <repo root>/api/migrations in every run mode:
  // tsx dev (cwd = repo root), compiled dist (cwd = repo root), Docker (WORKDIR /app).
  const dir = join(process.cwd(), 'api', 'migrations');
  const files = readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  const client = await pool.connect();
  try {
    await client.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK_KEY]);
    try {
      await client.query(
        'CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())',
      );
      const applied = new Set(
        (await client.query('SELECT name FROM schema_migrations')).rows.map((r: any) => r.name as string),
      );
      for (const file of files) {
        if (applied.has(file)) continue;
        const sql = readFileSync(join(dir, file), 'utf8');
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
      }
    } finally {
      await client.query('SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK_KEY]);
    }
  } finally {
    client.release();
  }
}
