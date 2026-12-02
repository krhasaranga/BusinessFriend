import type { FastifyInstance } from 'fastify';
import {
  CloseReconciliationSchema,
  calculateStockVariance,
} from '@businessfriend/shared';
import { prisma } from '../lib/prisma.js';
import { requireAdmin } from '../lib/auth.js';

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

export async function reconciliationRoutes(app: FastifyInstance) {
  app.get('/api/reconciliation/daily', { preHandler: [requireAdmin] }, async (request) => {
    const { date: rawDate } = request.query as { date?: string };
    const date = rawDate ?? todayStr();
    const producerId = request.user.producerId;

    const [riders, dispatches, deliveries, payments, reconciliations] = await Promise.all([
      prisma.user.findMany({
        where: { producerId, role: 'RIDER', isActive: true },
        select: { id: true, name: true, phone: true },
      }),
      prisma.riderDispatch.findMany({
        where: { producerId, date },
        include: { item: true },
      }),
      prisma.delivery.findMany({
        where: { producerId, deliveryDate: date },
        include: { lines: { include: { item: true } } },
      }),
      prisma.payment.findMany({
        where: { producerId, paymentDate: date },
      }),
      prisma.riderReconciliation.findMany({
        where: { producerId, date },
      }),
    ]);

    const summaries = riders.map((rider) => {
      const riderDispatches = dispatches.filter((d) => d.riderId === rider.id);
      const riderDeliveries = deliveries.filter((d) => d.riderId === rider.id);
      const riderPayments = payments.filter((p) => p.riderId === rider.id);
      const existingRec = reconciliations.find((r) => r.riderId === rider.id);

      const expectedCashCents = riderPayments
        .filter((p) => p.method === 'CASH')
        .reduce((sum, p) => sum + p.amountCents, 0);

      const transferCollectedCents = riderPayments
        .filter((p) => p.method === 'TRANSFER')
        .reduce((sum, p) => sum + p.amountCents, 0);

      const totalSalesCents = riderDeliveries.reduce((sum, d) => sum + d.netTotalCents, 0);
      const creditGivenCents = riderDeliveries.reduce(
        (sum, d) => sum + Math.max(0, d.creditDeltaCents),
        0,
      );

      const deliveredMap = new Map<string, number>();
      const returnedSpoiledMap = new Map<string, number>();
      for (const del of riderDeliveries) {
        for (const line of del.lines) {
          deliveredMap.set(line.itemId, (deliveredMap.get(line.itemId) ?? 0) + line.deliveredQty);
          returnedSpoiledMap.set(
            line.itemId,
            (returnedSpoiledMap.get(line.itemId) ?? 0) + line.returnedQty,
          );
        }
      }

      const items = riderDispatches.map((disp) => {
        const deliveredQty = deliveredMap.get(disp.itemId) ?? 0;
        const returnedSpoiledQty = returnedSpoiledMap.get(disp.itemId) ?? 0;
        const varianceQty = calculateStockVariance({
          dispatchedQty: disp.dispatchedQty,
          deliveredQty,
          leftoverFreshQty: disp.leftoverFreshQty,
        });
        return {
          itemId: disp.itemId,
          itemName: disp.item.name,
          unit: disp.item.unit,
          dispatchedQty: disp.dispatchedQty,
          deliveredQty,
          returnedSpoiledQty,
          leftoverFreshQty: disp.leftoverFreshQty,
          varianceQty,
        };
      });

      return {
        rider,
        date,
        deliveryCount: riderDeliveries.length,
        totalSalesCents,
        expectedCashCents,
        transferCollectedCents,
        creditGivenCents,
        actualCashCents: existingRec?.actualCashCents ?? null,
        status: existingRec?.status ?? 'PENDING',
        notes: existingRec?.notes ?? null,
        items,
      };
    });

    return { date, summaries };
  });

  app.post('/api/reconciliation/close', { preHandler: [requireAdmin] }, async (request, reply) => {
    const parsed = CloseReconciliationSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.flatten() });
    }

    const { riderId, date, actualCashCents, leftoverFreshByItem, notes } = parsed.data;
    const producerId = request.user.producerId;

    const reconciliation = await prisma.$transaction(async (tx) => {
      for (const entry of leftoverFreshByItem) {
        await tx.riderDispatch.updateMany({
          where: { producerId, riderId, date, itemId: entry.itemId },
          data: { leftoverFreshQty: entry.leftoverFreshQty },
        });
      }

      const cashPayments = await tx.payment.findMany({
        where: { producerId, riderId, paymentDate: date, method: 'CASH' },
      });
      const expectedCashCents = cashPayments.reduce((sum, p) => sum + p.amountCents, 0);

      return tx.riderReconciliation.upsert({
        where: {
          producerId_riderId_date: { producerId, riderId, date },
        },
        update: {
          expectedCashCents,
          actualCashCents,
          status: 'RECONCILED',
          notes,
          reconciledAt: new Date(),
        },
        create: {
          producerId,
          riderId,
          date,
          expectedCashCents,
          actualCashCents,
          status: 'RECONCILED',
          notes,
          reconciledAt: new Date(),
        },
      });
    });

    return { reconciliation };
  });
}
