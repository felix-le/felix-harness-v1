import { type FastifyInstance } from 'fastify';
import { pool, withTx } from '../db.js';
import { alreadyCancelled, cancellationClosed, notFound, validation } from '../errors.js';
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
      // Lock hierarchy classes → bookings → waitlist (arch-review-G2 finding 1):
      // lock the class row first, explicitly, before touching bookings/waitlist.
      await client.query(
        'SELECT id FROM classes WHERE id = (SELECT class_id FROM bookings WHERE id = $1 AND user_id = $2) FOR UPDATE',
        [id, userId],
      );
      const found = await client.query(
        `SELECT b.id, b.status, b.class_id, c.starts_at < now() + interval '60 minutes' AS closed
         FROM bookings b JOIN classes c ON c.id = b.class_id
         WHERE b.id = $1 AND b.user_id = $2 FOR UPDATE`,
        [id, userId],
      );
      if (found.rows.length === 0) throw notFound('Booking not found');
      const row = found.rows[0];
      if (row.status === 'CANCELLED') throw alreadyCancelled();
      // Twist §2 (D-T7): the 60-min window supersedes the old started check;
      // a started class is inside the closed window. At exactly 60:00 before
      // starts_at the cancel is still allowed (D-T4: strict <).
      if (row.closed) throw cancellationClosed();
      const updated = await client.query(
        "UPDATE bookings SET status = 'CANCELLED', cancelled_at = now() WHERE id = $1 RETURNING id, user_id, class_id, status, created_at, cancelled_at",
        [id],
      );
      // Auto-promotion (R24/I14): the earliest waitlisted user takes the freed
      // spot in this same transaction; the counter does not move (one out, one in).
      const earliest = await client.query(
        'DELETE FROM waitlist WHERE id = (SELECT id FROM waitlist WHERE class_id = $1 ORDER BY position ASC LIMIT 1) RETURNING id, user_id, position',
        [row.class_id],
      );
      if (earliest.rows.length > 0) {
        const entry = earliest.rows[0];
        const already = await client.query(
          "SELECT 1 FROM bookings WHERE user_id = $1 AND class_id = $2 AND status = 'CONFIRMED'",
          [entry.user_id, row.class_id],
        );
        if (already.rows.length === 0) {
          await client.query("INSERT INTO bookings (user_id, class_id, status) VALUES ($1, $2, 'CONFIRMED')", [
            entry.user_id,
            row.class_id,
          ]);
        }
        // Compact the remaining positions (deferrable unique constraint, TW1).
        await client.query('UPDATE waitlist SET position = position - 1 WHERE class_id = $1 AND position > $2', [
          row.class_id,
          entry.position,
        ]);
        // D-T10: if the user somehow already holds a CONFIRMED booking, the
        // stale entry is dropped and the spot frees instead of failing this cancel.
        if (already.rows.length > 0) {
          await client.query(
            'UPDATE classes SET confirmed_count = confirmed_count - 1 WHERE id = $1 AND confirmed_count > 0',
            [row.class_id],
          );
        }
      } else {
        await client.query(
          'UPDATE classes SET confirmed_count = confirmed_count - 1 WHERE id = $1 AND confirmed_count > 0',
          [row.class_id],
        );
      }
      return updated.rows[0];
    });
    return reply.send(bookingRow(cancelled));
  });
}
