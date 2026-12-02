import type { FastifyInstance } from 'fastify';
import bcrypt from 'bcryptjs';
import { CreateBusinessSchema, UpdateBusinessSchema } from '@businessfriend/shared';
import { prisma } from '../lib/prisma.js';
import { requireSuperAdmin } from '../lib/auth.js';

export async function platformRoutes(app: FastifyInstance) {
  app.get('/api/platform/businesses', { preHandler: [requireSuperAdmin] }, async () => {
    const businesses = await prisma.producer.findMany({
      include: {
        _count: {
          select: { users: true, items: true, outlets: true, deliveries: true },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
    return { businesses };
  });

  app.post('/api/platform/businesses', { preHandler: [requireSuperAdmin] }, async (request, reply) => {
    const parsed = CreateBusinessSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.flatten() });
    }

    const { name, currencySymbol, adminName, adminPhone, adminPin } = parsed.data;
    const pinHash = await bcrypt.hash(adminPin, 10);

    const created = await prisma.$transaction(async (tx) => {
      const business = await tx.producer.create({
        data: { name, currencySymbol },
      });

      const admin = await tx.user.create({
        data: {
          producerId: business.id,
          role: 'ADMIN',
          name: adminName,
          phone: adminPhone,
          pinHash,
        },
        select: { id: true, name: true, phone: true, role: true },
      });

      return { business, admin };
    });

    return reply.status(201).send(created);
  });

  app.patch('/api/platform/businesses/:id', { preHandler: [requireSuperAdmin] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = UpdateBusinessSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.flatten() });
    }

    const existing = await prisma.producer.findUnique({ where: { id } });
    if (!existing) {
      return reply.status(404).send({ error: 'Business account not found' });
    }

    const business = await prisma.producer.update({
      where: { id },
      data: parsed.data,
    });
    return { business };
  });

  // Switch active tenant context for Super Admin
  app.post('/api/platform/businesses/:id/switch', { preHandler: [requireSuperAdmin] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const business = await prisma.producer.findUnique({ where: { id } });
    if (!business) {
      return reply.status(404).send({ error: 'Business account not found' });
    }

    const token = app.jwt.sign({
      userId: request.user.userId,
      producerId: business.id,
      role: request.user.role,
      name: request.user.name,
    });

    return {
      token,
      business,
    };
  });
}
