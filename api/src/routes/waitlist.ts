import { type FastifyInstance } from 'fastify';
import { pool, withTx } from '../db.js';
import { alreadyBooked, alreadyWaitlisted, classStarted, notFound, spotAvailable, validation } from '../errors.js';
import { isUuid, parsePagination } from '../validate.js';

function waitlistRow(row: any) {
  return {
    id: row.id,
    user_id: row.user_id,
    class_id: row.class_id,
    position: row.position,
    created_at: row.created_at,
  };
}

export async function waitlistRoutes(app: FastifyInstance): Promise<void> {
  app.post('/classes/:id/waitlist', { onRequest: [app.authenticate] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!isUuid(id)) throw validation('Invalid id');
    const userId = req.user.sub;
    const entry = await withTx(async (client) => {
      // Rule order (twist §1.1 + D-T1): missing 404 → started 422 → spot free
      // 409 → already waitlisted 409 → already booked 409.
      // Lock the class row: concurrent joins serialize here, so the started,
      // capacity, duplicate and position checks see one consistent state (D-T5).
      const cls = await client.query(
        'SELECT id, capacity, confirmed_count, starts_at <= now() AS started FROM classes WHERE id = $1 FOR UPDATE',
        [id],
      );
      if (cls.rows.length === 0) throw notFound('Class not found');
      if (cls.rows[0].started) throw classStarted();
      if (cls.rows[0].confirmed_count < cls.rows[0].capacity) throw spotAvailable();
      const dup = await client.query('SELECT 1 FROM waitlist WHERE class_id = $1 AND user_id = $2', [id, userId]);
      if (dup.rows.length > 0) throw alreadyWaitlisted();
      const booked = await client.query(
        "SELECT 1 FROM bookings WHERE class_id = $1 AND user_id = $2 AND status = 'CONFIRMED'",
        [id, userId],
      );
      if (booked.rows.length > 0) throw alreadyBooked();
      try {
        const ins = await client.query(
          'INSERT INTO waitlist (user_id, class_id, position) VALUES ($1, $2, (SELECT COALESCE(MAX(position), 0) + 1 FROM waitlist WHERE class_id = $2)) RETURNING *',
          [userId, id],
        );
        return ins.rows[0];
      } catch (err: any) {
        // Backstop (arch-review-G2 finding 8): the explicit checks above run
        // under the class-row lock, so this should not fire; map by name.
        if (err?.code === '23505' && err?.constraint === 'waitlist_class_user_uniq') throw alreadyWaitlisted();
        throw err;
      }
    });
    return reply.status(201).send({ entry: waitlistRow(entry) });
  });

  app.get('/classes/:id/waitlist', { onRequest: [app.authenticate] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!isUuid(id)) throw validation('Invalid id');
    const { page, limit } = parsePagination(req.query as Record<string, unknown>);
    const cls = await pool.query('SELECT id FROM classes WHERE id = $1', [id]);
    if (cls.rows.length === 0) throw notFound('Class not found');
    const total = await pool.query('SELECT COUNT(*)::int AS total FROM waitlist WHERE class_id = $1', [id]);
    const offset = (page - 1) * limit;
    const rows = await pool.query(
      'SELECT * FROM waitlist WHERE class_id = $1 ORDER BY position ASC, id ASC LIMIT $2 OFFSET $3',
      [id, limit, offset],
    );
    return reply.send({ items: rows.rows.map(waitlistRow), page, limit, total: total.rows[0].total });
  });

  app.delete('/classes/:id/waitlist', { onRequest: [app.authenticate] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!isUuid(id)) throw validation('Invalid id');
    const userId = req.user.sub;
    const removed = await withTx(async (client) => {
      // Check the class first so the 404 message is correct (arch-review-G2
      // finding 3): "Class not found" vs "Waitlist entry not found".
      const cls = await client.query('SELECT id FROM classes WHERE id = $1 FOR UPDATE', [id]);
      if (cls.rows.length === 0) throw notFound('Class not found');
      const found = await client.query(
        'DELETE FROM waitlist WHERE class_id = $1 AND user_id = $2 RETURNING *',
        [id, userId],
      );
      if (found.rows.length === 0) throw notFound('Waitlist entry not found');
      const entry = found.rows[0];
      // Compact the remaining positions. The (class_id, position) unique
      // constraint is DEFERRABLE INITIALLY DEFERRED (finding 5), so the
      // shift is checked at COMMIT, when the state is consistent again.
      await client.query('UPDATE waitlist SET position = position - 1 WHERE class_id = $1 AND position > $2', [
        id,
        entry.position,
      ]);
      return entry;
    });
    return reply.send({ entry: waitlistRow(removed) });
  });
}
