import Fastify from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import { prisma } from './lib/prisma.js';
import { authRoutes } from './routes/auth.js';
import { catalogRoutes } from './routes/catalog.js';
import { inventoryRoutes } from './routes/inventory.js';
import { deliveryRoutes } from './routes/deliveries.js';
import { reconciliationRoutes } from './routes/reconciliation.js';
import { platformRoutes } from './routes/platform.js';

export function buildApp() {
  const app = Fastify({ logger: true });

  app.register(cors, { origin: true });
  app.register(jwt, {
    secret: process.env.JWT_SECRET ?? 'dev-secret-change-in-production',
  });

  app.get('/health', async () => ({ status: 'ok' }));

  app.get('/health/ready', async (_request, reply) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      return { status: 'ready' };
    } catch {
      return reply.status(503).send({ status: 'unavailable' });
    }
  });

  app.register(authRoutes);
  app.register(catalogRoutes);
  app.register(inventoryRoutes);
  app.register(deliveryRoutes);
  app.register(reconciliationRoutes);
  app.register(platformRoutes);

  return app;
}
