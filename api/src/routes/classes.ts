import { type FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';
import { pool } from '../db.js';
import { notFound, validation } from '../errors.js';
import { isUuid, parseDateFilter, parsePagination } from '../validate.js';

const CreateBody = Type.Object({
  title: Type.String({ minLength: 1 }),
  description: Type.Optional(Type.String()),
  capacity: Type.Integer({ minimum: 1, maximum: 2147483647 }),
  starts_at: Type.String({ format: 'date-time' }),
  duration_minutes: Type.Integer({ minimum: 15, maximum: 180 }),
  price_cents: Type.Integer({ minimum: 0, maximum: Number.MAX_SAFE_INTEGER }),
});

type CreateInput = {
  title: string;
  description?: string;
  capacity: number;
  starts_at: string;
  duration_minutes: number;
  price_cents: number;
};

function classRow(row: any) {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    capacity: row.capacity,
    confirmed_count: row.confirmed_count,
    starts_at: row.starts_at,
    duration_minutes: row.duration_minutes,
    price_cents: row.price_cents,
    created_at: row.created_at,
  };
}

export async function classesRoutes(app: FastifyInstance): Promise<void> {
  app.post(
    '/classes',
    { onRequest: [app.authenticate], schema: { body: CreateBody } },
    async (req, reply) => {
      const b = req.body as CreateInput;
      // Future check against DB now() (D10/I12).
      const future = await pool.query('SELECT $1::timestamptz > now() AS future', [b.starts_at]);
      if (!future.rows[0].future) throw validation('starts_at must be in the future');
      const result = await pool.query(
        'INSERT INTO classes (title, description, capacity, starts_at, duration_minutes, price_cents) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *',
        [b.title, b.description ?? null, b.capacity, b.starts_at, b.duration_minutes, b.price_cents],
      );
      return reply.status(201).send(classRow(result.rows[0]));
    },
  );

  app.get('/classes', async (req, reply) => {
    const query = req.query as Record<string, unknown>;
    const { page, limit } = parsePagination(query);
    const date = parseDateFilter(query);
    const where: string[] = [];
    const params: unknown[] = [];
    if (date) {
      params.push(date);
      where.push(`(starts_at AT TIME ZONE 'UTC')::date = $${params.length}`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const total = await pool.query(`SELECT COUNT(*)::int AS total FROM classes ${whereSql}`, params);
    const offset = (page - 1) * limit;
    const rows = await pool.query(
      `SELECT * FROM classes ${whereSql} ORDER BY starts_at ASC, id ASC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset],
    );
    return reply.send({ items: rows.rows.map(classRow), page, limit, total: total.rows[0].total });
  });

  app.get('/classes/:id', async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!isUuid(id)) throw validation('Invalid id');
    const result = await pool.query('SELECT * FROM classes WHERE id = $1', [id]);
    const row = result.rows[0];
    if (!row) throw notFound('Class not found');
    return reply.send({ ...classRow(row), spots_left: row.capacity - row.confirmed_count });
  });
}
