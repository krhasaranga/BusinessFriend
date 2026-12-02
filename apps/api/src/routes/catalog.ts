import type { FastifyInstance } from 'fastify';
import bcrypt from 'bcryptjs';
import {
  CreateItemSchema,
  CreateOutletSchema,
  CreateRiderSchema,
  UpdateItemSchema,
  UpdateOutletSchema,
  UpsertOutletPriceSchema,
} from '@businessfriend/shared';
import { prisma } from '../lib/prisma.js';
import { authenticate, requireAdmin } from '../lib/auth.js';

export async function catalogRoutes(app: FastifyInstance) {
  // List all active items (used by both Admin and Riders)
  app.get('/api/items', { preHandler: [authenticate] }, async (request) => {
    const items = await prisma.item.findMany({
      where: { producerId: request.user.producerId, isActive: true },
      orderBy: { name: 'asc' },
    });
    return { items };
  });

  app.post('/api/items', { preHandler: [requireAdmin] }, async (request, reply) => {
    const parsed = CreateItemSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.flatten() });
    }
    const item = await prisma.item.create({
      data: {
        producerId: request.user.producerId,
        ...parsed.data,
      },
    });
    return reply.status(201).send({ item });
  });

  app.patch('/api/items/:id', { preHandler: [requireAdmin] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = UpdateItemSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.flatten() });
    }
    const existing = await prisma.item.findFirst({
      where: { id, producerId: request.user.producerId },
    });
    if (!existing) {
      return reply.status(404).send({ error: 'Item not found' });
    }
    const item = await prisma.item.update({
      where: { id },
      data: parsed.data,
    });
    return { item };
  });

  // List all active staff (Admin, Manager, Producer, Rider)
  app.get('/api/staff', { preHandler: [requireAdmin] }, async (request) => {
    const staff = await prisma.user.findMany({
      where: { producerId: request.user.producerId, isActive: true },
      select: { id: true, name: true, phone: true, role: true },
      orderBy: [{ role: 'asc' }, { name: 'asc' }],
    });
    return { staff };
  });

  // List riders for the producer
  app.get('/api/riders', { preHandler: [requireAdmin] }, async (request) => {
    const riders = await prisma.user.findMany({
      where: { producerId: request.user.producerId, role: 'RIDER', isActive: true },
      select: { id: true, name: true, phone: true },
      orderBy: { name: 'asc' },
    });
    return { riders };
  });

  app.post('/api/riders', { preHandler: [requireAdmin] }, async (request, reply) => {
    const parsed = CreateRiderSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.flatten() });
    }
    if (
      (parsed.data.role === 'SUPER_ADMIN' || parsed.data.role === 'ADMIN') &&
      request.user.role !== 'SUPER_ADMIN' &&
      request.user.role !== 'ADMIN'
    ) {
      return reply.status(403).send({ error: 'Only Admin or Super Admin can create Admin accounts' });
    }
    const pinHash = await bcrypt.hash(parsed.data.pin, 10);
    const rider = await prisma.user.create({
      data: {
        producerId: request.user.producerId,
        role: parsed.data.role,
        name: parsed.data.name,
        phone: parsed.data.phone,
        pinHash,
      },
      select: { id: true, name: true, phone: true, role: true },
    });
    return reply.status(201).send({ rider });
  });

  // List outlets with custom prices; riders see assigned outlets first + all outlets available
  app.get('/api/outlets', { preHandler: [authenticate] }, async (request) => {
    const outlets = await prisma.retailOutlet.findMany({
      where: { producerId: request.user.producerId },
      include: {
        assignedRider: { select: { id: true, name: true } },
        customPrices: true,
      },
      orderBy: [{ routeOrder: 'asc' }, { name: 'asc' }],
    });
    return { outlets };
  });

  app.post('/api/outlets', { preHandler: [requireAdmin] }, async (request, reply) => {
    const parsed = CreateOutletSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.flatten() });
    }
    const outlet = await prisma.retailOutlet.create({
      data: {
        producerId: request.user.producerId,
        ...parsed.data,
      },
    });
    return reply.status(201).send({ outlet });
  });

  app.patch('/api/outlets/:id', { preHandler: [requireAdmin] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = UpdateOutletSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.flatten() });
    }
    const existing = await prisma.retailOutlet.findFirst({
      where: { id, producerId: request.user.producerId },
    });
    if (!existing) {
      return reply.status(404).send({ error: 'Outlet not found' });
    }
    const outlet = await prisma.retailOutlet.update({
      where: { id },
      data: parsed.data,
      include: {
        assignedRider: { select: { id: true, name: true } },
        customPrices: true,
      },
    });
    return { outlet };
  });

  // Set or update custom wholesale price for an outlet+item
  app.put('/api/outlets/prices', { preHandler: [requireAdmin] }, async (request, reply) => {
    const parsed = UpsertOutletPriceSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.flatten() });
    }
    const outlet = await prisma.retailOutlet.findFirst({
      where: { id: parsed.data.outletId, producerId: request.user.producerId },
    });
    if (!outlet) {
      return reply.status(404).send({ error: 'Outlet not found' });
    }

    const price = await prisma.outletItemPrice.upsert({
      where: {
        outletId_itemId: {
          outletId: parsed.data.outletId,
          itemId: parsed.data.itemId,
        },
      },
      update: { customPriceCents: parsed.data.customPriceCents },
      create: parsed.data,
    });
    return { price };
  });
}
