import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { DailyBatchEntrySchema, RiderDispatchEntrySchema } from '@businessfriend/shared';
import { prisma } from '../lib/prisma.js';
import { authenticate, requireAdmin, requireProducerOrManager } from '../lib/auth.js';

const DateQuerySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

export async function inventoryRoutes(app: FastifyInstance) {
  app.get('/api/batches', { preHandler: [requireProducerOrManager] }, async (request) => {
    const query = DateQuerySchema.parse(request.query);
    const date = query.date ?? todayStr();
    const batches = await prisma.dailyBatch.findMany({
      where: { producerId: request.user.producerId, date },
      include: { item: true },
    });
    return { date, batches };
  });

  app.post('/api/batches', { preHandler: [requireProducerOrManager] }, async (request, reply) => {
    const parsed = z.array(DailyBatchEntrySchema).min(1).safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.flatten() });
    }

    const producerId = request.user.producerId;
    const results = await prisma.$transaction(
      parsed.data.map((entry) =>
        prisma.dailyBatch.upsert({
          where: {
            producerId_date_itemId: {
              producerId,
              date: entry.date,
              itemId: entry.itemId,
            },
          },
          update: { preparedQty: entry.preparedQty },
          create: {
            producerId,
            date: entry.date,
            itemId: entry.itemId,
            preparedQty: entry.preparedQty,
          },
        }),
      ),
    );
    return { batches: results };
  });

  app.get('/api/dispatches', { preHandler: [requireProducerOrManager] }, async (request) => {
    const query = DateQuerySchema.parse(request.query);
    const date = query.date ?? todayStr();
    const dispatches = await prisma.riderDispatch.findMany({
      where: { producerId: request.user.producerId, date },
      include: {
        rider: { select: { id: true, name: true, phone: true } },
        item: true,
      },
    });
    return { date, dispatches };
  });

  app.post('/api/dispatches', { preHandler: [requireAdmin] }, async (request, reply) => {
    const parsed = z.array(RiderDispatchEntrySchema).min(1).safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.flatten() });
    }

    const producerId = request.user.producerId;
    const results = await prisma.$transaction(
      parsed.data.map((entry) =>
        prisma.riderDispatch.upsert({
          where: {
            producerId_riderId_date_itemId: {
              producerId,
              riderId: entry.riderId,
              date: entry.date,
              itemId: entry.itemId,
            },
          },
          update: { dispatchedQty: entry.dispatchedQty },
          create: {
            producerId,
            riderId: entry.riderId,
            date: entry.date,
            itemId: entry.itemId,
            dispatchedQty: entry.dispatchedQty,
          },
        }),
      ),
    );
    return { dispatches: results };
  });

  // Rider endpoint: returns today's assigned stock minus already-delivered quantities
  app.get('/api/dispatches/rider/today', { preHandler: [authenticate] }, async (request) => {
    const date = todayStr();
    const { producerId, userId: riderId } = request.user;

    const [dispatches, deliveries] = await Promise.all([
      prisma.riderDispatch.findMany({
        where: { producerId, riderId, date },
        include: { item: true },
      }),
      prisma.delivery.findMany({
        where: { producerId, riderId, deliveryDate: date },
        include: { lines: true },
      }),
    ]);

    const deliveredByItem = new Map<string, number>();
    for (const d of deliveries) {
      for (const line of d.lines) {
        deliveredByItem.set(line.itemId, (deliveredByItem.get(line.itemId) ?? 0) + line.deliveredQty);
      }
    }

    const stock = dispatches.map((d) => {
      const deliveredQty = deliveredByItem.get(d.itemId) ?? 0;
      return {
        itemId: d.itemId,
        itemName: d.item.name,
        unit: d.item.unit,
        dispatchedQty: d.dispatchedQty,
        deliveredQty,
        remainingQty: Math.max(0, d.dispatchedQty - deliveredQty),
      };
    });

    return { date, stock };
  });
}
