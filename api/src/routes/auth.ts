import { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import { Type } from '@sinclair/typebox';
import { pool } from '../db.js';
import { conflict, unauthorized } from '../errors.js';
import { hashPassword, normalizeEmail, verifyPassword } from '../auth.js';

declare module 'fastify' {
  interface FastifyInstance {
    authenticate: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: { sub: string };
    user: { sub: string };
  }
}

const RegisterBody = Type.Object({
  email: Type.String({ format: 'email' }),
  password: Type.String({ minLength: 8 }),
  name: Type.String({ minLength: 1 }),
});

const LoginBody = Type.Object({
  email: Type.String({ format: 'email' }),
  password: Type.String({ minLength: 1 }),
});

export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.post('/auth/register', { schema: { body: RegisterBody } }, async (req, reply) => {
    const { email, password, name } = req.body as { email: string; password: string; name: string };
    const normalized = normalizeEmail(email);
    const passwordHash = await hashPassword(password);
    const result = await pool
      .query(
        'INSERT INTO users (email, password_hash, name) VALUES ($1, $2, $3) RETURNING id, email, name, created_at',
        [normalized, passwordHash, name],
      )
      .catch((err: any) => {
        if (err?.code === '23505') throw conflict('Email already registered');
        throw err;
      });
    const user = result.rows[0];
    return reply.status(201).send({
      user: { id: user.id, email: user.email, name: user.name, created_at: user.created_at },
    });
  });

  app.post('/auth/login', { schema: { body: LoginBody } }, async (req, reply) => {
    const { email, password } = req.body as { email: string; password: string };
    const normalized = normalizeEmail(email);
    const result = await pool.query('SELECT id, password_hash FROM users WHERE email = $1', [normalized]);
    const row = result.rows[0];
    const ok = row ? await verifyPassword(row.password_hash, password) : false;
    if (!ok) throw unauthorized('Invalid email or password');
    const token = app.jwt.sign({ sub: row.id }, { expiresIn: '24h' });
    return reply.send({ token });
  });
}
