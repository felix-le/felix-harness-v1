import { randomBytes } from 'node:crypto';

export const config = {
  port: Number(process.env.PORT || 8080),
  databaseUrl: process.env.DATABASE_URL || 'postgres://postgres:dev@localhost:5432/app',
  // Empty secret: random per start. Never a fixed default.
  jwtSecret: process.env.JWT_SECRET || randomBytes(32).toString('hex'),
  bodyLimit: 10240,
  maxParamLength: 65536,
  drainLimit: 64 * 1024 * 1024,
  requestTimeout: 30000,
  headersTimeout: 15000,
  connectionsCheckingInterval: 1000,
  drainStallMs: 5000,
  poolMax: 20,
  poolWaitMs: 5000,
  lockTimeoutMs: 4000,
  statementTimeoutMs: 5000,
};
