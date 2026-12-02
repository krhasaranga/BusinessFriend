import type { FastifyInstance } from 'fastify';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { authenticate } from '../lib/auth.js';

const LoginSchema = z.object({
  phone: z.string().min(4).max(30),
  pin: z.string().min(4).max(12),
});

export async function authRoutes(app: FastifyInstance) {
  app.post('/api/auth/login', async (request, reply) => {
    const parsed = LoginSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.flatten() });
    }

    const user = await prisma.user.findFirst({
      where: { phone: parsed.data.phone, isActive: true },
      include: { producer: true },
    });

    if (!user) {
      return reply.status(401).send({ error: 'Invalid phone or PIN' });
    }

    if (!user.producer.isActive && user.role !== 'SUPER_ADMIN') {
      return reply.status(403).send({ error: 'Business account is suspended' });
    }

    const valid = await bcrypt.compare(parsed.data.pin, user.pinHash);
    if (!valid) {
      return reply.status(401).send({ error: 'Invalid phone or PIN' });
    }

    const token = app.jwt.sign({
      userId: user.id,
      producerId: user.producerId,
      role: user.role,
      name: user.name,
    });

    return {
      token,
      user: {
        id: user.id,
        name: user.name,
        role: user.role,
        phone: user.phone,
        producerId: user.producerId,
        producerName: user.producer.name,
        currencySymbol: user.producer.currencySymbol,
      },
    };
  });

  app.get('/api/auth/me', { preHandler: [authenticate] }, async (request) => {
    const producer = await prisma.producer.findUnique({
      where: { id: request.user.producerId },
    });
    return {
      user: request.user,
      producer,
    };
  });
}
