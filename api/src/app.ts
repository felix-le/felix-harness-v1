import Fastify, { type FastifyInstance } from 'fastify';
import swagger from '@fastify/swagger';
import jwt from '@fastify/jwt';
import { config } from './config.js';
import { pool } from './db.js';
import { mapError, unauthorized } from './errors.js';
import { authRoutes } from './routes/auth.js';
import { classesRoutes } from './routes/classes.js';
import { bookRoutes } from './routes/book.js';
import { bookingsRoutes } from './routes/bookings.js';
import { waitlistRoutes } from './routes/waitlist.js';

/** Routes that require auth (J2 adds the auth hook). The oversize-body hook skips
 *  them when no Authorization header is present, so the auth hook answers 401
 *  first (D8, D-19). Everywhere else the hook drains the body and answers 413. */
function isProtected(req: { method: string; url: string }): boolean {
  const url = req.url.split('?')[0];
  if (req.method === 'POST' && url.startsWith('/classes')) return true;
  if (url === '/bookings' || url.startsWith('/bookings/')) return true;
  return false;
}

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: process.env.NODE_ENV === 'test' || process.env.VITEST ? false : true,
    bodyLimit: config.bodyLimit,
    requestTimeout: config.requestTimeout,
    connectionTimeout: config.requestTimeout,
    http: { headersTimeout: config.headersTimeout, connectionsCheckingInterval: config.connectionsCheckingInterval },
    maxParamLength: config.maxParamLength,
    frameworkErrors: (err, _req, reply: any) => {
      const tooLong = (err as { code?: string }).code === 'FST_ERR_MAX_PARAM_LENGTH';
      reply.status(tooLong ? 404 : 400).send({
        error: tooLong ? 'NOT_FOUND' : 'VALIDATION',
        message: tooLong ? 'Not found' : 'Bad request',
      });
    },
    ajv: { customOptions: { coerceTypes: false, removeAdditional: false, allErrors: false } },
  });

  // Register swagger before every route, /health included, so OpenAPI lists every path.
  await app.register(swagger, {
    openapi: { info: { title: 'FitClass Booking API', version: '1.0.0' } },
  });

  // JWT HS256 (C1 token). Algorithm is pinned on verify by @fastify/jwt.
  await app.register(jwt, { secret: config.jwtSecret });
  // Auth runs in onRequest (never preHandler): Fastify parses the body and
  // validates the schema before preHandler, so a request with no token and a
  // bad body would get 400/415 instead of 401.
  app.decorate('authenticate', async (req, _reply) => {
    try {
      await req.jwtVerify();
    } catch {
      throw unauthorized();
    }
    if (!req.user?.sub) throw unauthorized();
  });

  // Oversize declared body: consume it (bounded) before answering, so the client
  // finishes sending and reliably reads the 413 instead of a reset socket.
  app.addHook('onRequest', async (req, reply) => {
    if (isProtected(req) && !req.headers.authorization) return; // auth answers 401 first (D8)
    const len = Number(req.headers['content-length']);
    if (!Number.isFinite(len) || len <= config.bodyLimit) return;
    if (len <= config.drainLimit) {
      let stalled = false;
      await new Promise<void>((resolve) => {
        let timer: NodeJS.Timeout;
        const arm = () => {
          clearTimeout(timer);
          timer = setTimeout(() => { stalled = true; resolve(); }, config.drainStallMs);
        };
        const done = () => { clearTimeout(timer); resolve(); };
        req.raw.on('data', arm);
        req.raw.on('end', done);
        req.raw.on('error', done);
        req.raw.on('close', done);
        arm();
        req.raw.resume();
      });
      if (stalled) {
        reply.header('connection', 'close');
        reply.raw.once('finish', () => req.raw.destroy());
        return reply.status(413).send({ error: 'VALIDATION', message: 'Body too large' });
      }
    }
    reply.header('connection', 'close');
    return reply.status(413).send({ error: 'VALIDATION', message: 'Body too large' });
  });

  // Chunked oversize bodies have no Content-Length, so the hook above cannot see
  // them. Fastify rejects at bodyLimit; drain the rest (bounded) before replying 413
  // so the client reads it instead of a reset.
  const drainRest = (raw: import('node:http').IncomingMessage) =>
    new Promise<void>((resolve) => {
      if (raw.complete || raw.destroyed) return resolve();
      let seen = 0;
      let timer: NodeJS.Timeout;
      const done = () => { clearTimeout(timer); resolve(); };
      const arm = () => { clearTimeout(timer); timer = setTimeout(done, config.drainStallMs); };
      raw.on('data', (d: Buffer) => { seen += d.length; if (seen > config.drainLimit) done(); else arm(); });
      raw.on('end', done);
      raw.on('error', done);
      raw.on('close', done);
      arm();
      raw.resume();
    });

  app.setErrorHandler(async (err, req, reply) => {
    const m = mapError(err);
    if (m.status === 413 && !req.raw.complete) {
      reply.header('connection', 'close');
      await drainRest(req.raw);
    }
    if (m.status === 500) req.log.error({ err }, 'unhandled error');
    reply.status(m.status).send({ error: m.code, message: m.message });
  });
  app.setNotFoundHandler((_req, reply) => {
    reply.status(404).send({ error: 'NOT_FOUND', message: 'Not found' });
  });

  // Unknown media types on routes with a JSON body -> 415 (X15).
  // Fastify 5's default parses an unknown content type as a raw string, which
  // then fails schema validation as 400; the framework cases want 415.
  // The '*' catch-all covers every type except text/plain, which Fastify
  // handles with a built-in default parser that takes precedence over '*'.
  const unsupportedMedia = (_req: any, _payload: any, done: (err?: any) => void) => {
    const err: any = new Error('Unsupported media type');
    err.statusCode = 415;
    err.code = 'FST_ERR_CTP_INVALID_MEDIA_TYPE';
    done(err);
  };
  app.addContentTypeParser('*', unsupportedMedia);
  app.addContentTypeParser('text/plain', unsupportedMedia);

  app.get('/health', async (_req, reply) => {
    await pool.query('SELECT 1');
    return reply.send({ status: 'ok' });
  });

  await app.register(authRoutes);
  await app.register(classesRoutes);
  await app.register(bookRoutes);
  await app.register(waitlistRoutes);
  await app.register(bookingsRoutes);

  return app;
}
