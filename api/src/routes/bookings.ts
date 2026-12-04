import { type FastifyInstance } from 'fastify';
import { pool, withTx } from '../db.js';
import { alreadyCancelled, classStarted, notFound, validation } from '../errors.js';
import { isUuid, parsePagination } from '../validate.js';

function bookingRow(row: any) {
  return {
    id: row.id,
    user_id: row.user_id,
    class_id: row.class_id,
    status: row.status,
    created_at: row.created_at,
    cancelled_at: row.cancelled_at ?? null,
  };
}

export async function bookingsRoutes(app: FastifyInstance): Promise<void> {
  app.get('/bookings', { onRequest: [app.authenticate] }, async (req, reply) => {
    const query = req.query as Record<string, unknown>;
    const { page, limit } = parsePagination(query);
    const status = query.status;
    if (status !== undefined && status !== 'CONFIRMED' && status !== 'CANCELLED') {
      throw validation('Invalid status');
    }
    const where: string[] = ['user_id = $1'];
    const params: unknown[] = [req.user.sub];
    if (status !== undefined) {
      params.push(status);
      where.push(`status = $${params.length}`);
    }
    const whereSql = `WHERE ${where.join(' AND ')}`;
    const total = await pool.query(`SELECT COUNT(*)::int AS total FROM bookings ${whereSql}`, params);
    const offset = (page - 1) * limit;
    const rows = await pool.query(
      `SELECT * FROM bookings ${whereSql} ORDER BY created_at DESC, id DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset],
    );
    return reply.send({ items: rows.rows.map(bookingRow), page, limit, total: total.rows[0].total });
  });

  app.get('/bookings/:id', { onRequest: [app.authenticate] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!isUuid(id)) throw validation('Invalid id');
    const result = await pool.query('SELECT * FROM bookings WHERE id = $1 AND user_id = $2', [id, req.user.sub]);
    const row = result.rows[0];
    if (!row) throw notFound('Booking not found');
    return reply.send(bookingRow(row));
  });

  app.delete('/bookings/:id', { onRequest: [app.authenticate] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!isUuid(id)) throw validation('Invalid id');
    const userId = req.user.sub;
    const cancelled = await withTx(async (client) => {
      const found = await client.query(
        `SELECT b.id, b.status, b.class_id, c.starts_at <= now() AS started
         FROM bookings b JOIN classes c ON c.id = b.class_id
         WHERE b.id = $1 AND b.user_id = $2 FOR UPDATE`,
        [id, userId],
      );
      if (found.rows.length === 0) throw notFound('Booking not found');
      const row = found.rows[0];
      if (row.status === 'CANCELLED') throw alreadyCancelled();
      // Cancel of a started class is 409 (spec §4.7); book of a started class is 422 (§4.5).
      if (row.started) throw classStarted(409);
      const updated = await client.query(
        "UPDATE bookings SET status = 'CANCELLED', cancelled_at = now() WHERE id = $1 RETURNING id, user_id, class_id, status, created_at, cancelled_at",
        [id],
      );
      await client.query(
        'UPDATE classes SET confirmed_count = confirmed_count - 1 WHERE id = $1 AND confirmed_count > 0',
        [row.class_id],
      );
      return updated.rows[0];
    });
    return reply.send(bookingRow(cancelled));
  });
}
