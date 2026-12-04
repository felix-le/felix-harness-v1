import { type FastifyInstance } from 'fastify';
import { pool, withTx } from '../db.js';
import { alreadyBooked, classFull, classStarted, notFound, validation } from '../errors.js';
import { isUuid } from '../validate.js';

export async function bookRoutes(app: FastifyInstance): Promise<void> {
  app.post('/classes/:id/book', { onRequest: [app.authenticate] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!isUuid(id)) throw validation('Invalid id');
    const userId = req.user.sub;
    const booking = await withTx(async (client) => {
      // Rule order (spec §4.5): missing 404 → started 422 → full 409 → already booked 409.
      // Lock the class row: concurrent bookers of the same class serialize here,
      // so the started check and the capacity check see one consistent state.
      const cls = await client.query(
        'SELECT id, starts_at <= now() AS started FROM classes WHERE id = $1 FOR UPDATE',
        [id],
      );
      if (cls.rows.length === 0) throw notFound('Class not found');
      if (cls.rows[0].started) throw classStarted();
      // Atomic capacity check: one conditional write; 0 rows = full (I1).
      const bumped = await client.query(
        'UPDATE classes SET confirmed_count = confirmed_count + 1 WHERE id = $1 AND confirmed_count < capacity RETURNING confirmed_count',
        [id],
      );
      if (bumped.rows.length === 0) throw classFull();
      try {
        const ins = await client.query(
          "INSERT INTO bookings (user_id, class_id, status) VALUES ($1, $2, 'CONFIRMED') RETURNING id, user_id, class_id, status, created_at, cancelled_at",
          [userId, id],
        );
        return ins.rows[0];
      } catch (err: any) {
        // Partial unique index bookings_one_confirmed (I2). The bump above
        // rolls back with the transaction, so the counter stays correct.
        if (err?.code === '23505') throw alreadyBooked();
        throw err;
      }
    });
    return reply.status(201).send({
      id: booking.id,
      user_id: booking.user_id,
      class_id: booking.class_id,
      status: booking.status,
      created_at: booking.created_at,
      cancelled_at: booking.cancelled_at ?? null,
    });
  });
}
