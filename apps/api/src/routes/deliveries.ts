import type { FastifyInstance } from 'fastify';
import {
  RecordPaymentSchema,
  SyncDeliverySchema,
  calculateBillSummary,
  resolveUnitPrice,
} from '@businessfriend/shared';
import { prisma } from '../lib/prisma.js';
import { authenticate } from '../lib/auth.js';

export async function deliveryRoutes(app: FastifyInstance) {
  // List deliveries (optionally filtered by date or outletId)
  app.get('/api/deliveries', { preHandler: [authenticate] }, async (request) => {
    const { date, outletId } = request.query as { date?: string; outletId?: string };
    const deliveries = await prisma.delivery.findMany({
      where: {
        producerId: request.user.producerId,
        ...(date ? { deliveryDate: date } : {}),
        ...(outletId ? { outletId } : {}),
      },
      include: {
        outlet: { select: { id: true, name: true } },
        rider: { select: { id: true, name: true } },
        lines: { include: { item: { select: { id: true, name: true, unit: true } } } },
      },
      orderBy: { deliveredAt: 'desc' },
    });
    return { deliveries };
  });

  // Idempotent offline-first delivery sync
  app.post('/api/deliveries/sync', { preHandler: [authenticate] }, async (request, reply) => {
    const parsed = SyncDeliverySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.flatten() });
    }

    const input = parsed.data;
    const { producerId, userId: riderId } = request.user;

    // Idempotency check: if this offline mutation already synced, return it
    const existing = await prisma.delivery.findUnique({
      where: {
        producerId_clientMutationId: {
          producerId,
          clientMutationId: input.clientMutationId,
        },
      },
      include: { lines: true, outlet: true },
    });

    if (existing) {
      return { delivery: existing, deduplicated: true };
    }

    const result = await prisma.$transaction(async (tx) => {
      const outlet = await tx.retailOutlet.findFirst({
        where: { id: input.outletId, producerId },
        include: { customPrices: true },
      });
      if (!outlet) {
        throw new Error('OUTLET_NOT_FOUND');
      }

      const itemIds = input.items.map((i) => i.itemId);
      const items = await tx.item.findMany({
        where: { id: { in: itemIds }, producerId },
      });
      const itemMap = new Map(items.map((i) => [i.id, i]));
      const customPriceMap = new Map(
        outlet.customPrices.map((cp) => [cp.itemId, cp.customPriceCents]),
      );

      const resolvedLines = input.items.map((line) => {
        const item = itemMap.get(line.itemId);
        if (!item) {
          throw new Error(`ITEM_NOT_FOUND:${line.itemId}`);
        }
        const safeReturned = item.allowReturns ? line.returnedQty : 0;
        const unitPriceCents = resolveUnitPrice(
          item.defaultPriceCents,
          customPriceMap.get(item.id),
        );
        return {
          itemId: item.id,
          deliveredQty: line.deliveredQty,
          returnedQty: safeReturned,
          unitPriceCents,
        };
      });

      const summary = calculateBillSummary({
        lines: resolvedLines,
        previousBalanceCents: outlet.creditBalanceCents,
        paidCashCents: input.paidCashCents,
        paidTransferCents: input.paidTransferCents,
      });

      const deliveryDate = input.deliveredAt.slice(0, 10);
      const billNumber = `INV-${deliveryDate.replace(/-/g, '')}-${input.clientMutationId.slice(0, 6).toUpperCase()}`;

      const delivery = await tx.delivery.create({
        data: {
          producerId,
          clientMutationId: input.clientMutationId,
          riderId,
          outletId: outlet.id,
          deliveredAt: new Date(input.deliveredAt),
          deliveryDate,
          billNumber,
          previousBalanceCents: outlet.creditBalanceCents,
          netTotalCents: summary.netTotalCents,
          paidCashCents: input.paidCashCents,
          paidTransferCents: input.paidTransferCents,
          creditDeltaCents: summary.creditDeltaCents,
          newBalanceCents: summary.newBalanceCents,
          lines: {
            create: resolvedLines.map((line, idx) => ({
              itemId: line.itemId,
              deliveredQty: line.deliveredQty,
              returnedQty: line.returnedQty,
              unitPriceCents: line.unitPriceCents,
              lineTotalCents: summary.lineTotalsCents[idx],
            })),
          },
        },
        include: {
          lines: { include: { item: true } },
          outlet: true,
        },
      });

      await tx.retailOutlet.update({
        where: { id: outlet.id },
        data: { creditBalanceCents: summary.newBalanceCents },
      });

      if (input.paidCashCents > 0) {
        await tx.payment.create({
          data: {
            producerId,
            outletId: outlet.id,
            riderId,
            deliveryId: delivery.id,
            method: 'CASH',
            amountCents: input.paidCashCents,
            paymentDate: deliveryDate,
          },
        });
      }

      if (input.paidTransferCents > 0) {
        await tx.payment.create({
          data: {
            producerId,
            outletId: outlet.id,
            riderId,
            deliveryId: delivery.id,
            method: 'TRANSFER',
            amountCents: input.paidTransferCents,
            referenceNote: input.transferReference,
            paymentDate: deliveryDate,
          },
        });
      }

      return delivery;
    });

    return reply.status(201).send({ delivery: result, deduplicated: false });
  });

  // Standalone credit payment collection (e.g., outlet pays off old balance)
  app.post('/api/payments', { preHandler: [authenticate] }, async (request, reply) => {
    const parsed = RecordPaymentSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.flatten() });
    }

    const { producerId, userId: riderId } = request.user;
    const { outletId, method, amountCents, referenceNote } = parsed.data;
    const paymentDate = new Date().toISOString().slice(0, 10);

    const updated = await prisma.$transaction(async (tx) => {
      const outlet = await tx.retailOutlet.findFirst({
        where: { id: outletId, producerId },
      });
      if (!outlet) {
        throw new Error('OUTLET_NOT_FOUND');
      }

      const payment = await tx.payment.create({
        data: {
          producerId,
          outletId,
          riderId,
          method,
          amountCents,
          referenceNote,
          paymentDate,
        },
      });

      const updatedOutlet = await tx.retailOutlet.update({
        where: { id: outletId },
        data: { creditBalanceCents: outlet.creditBalanceCents - amountCents },
      });

      return { payment, outlet: updatedOutlet };
    });

    return reply.status(201).send(updated);
  });

  // Structured bill payload for PDF/image rendering per outlet
  app.get('/api/deliveries/:id/bill', { preHandler: [authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const delivery = await prisma.delivery.findFirst({
      where: { id, producerId: request.user.producerId },
      include: {
        producer: true,
        outlet: true,
        rider: { select: { id: true, name: true, phone: true } },
        lines: { include: { item: true } },
      },
    });

    if (!delivery) {
      return reply.status(404).send({ error: 'Delivery not found' });
    }

    return { bill: delivery };
  });
}
