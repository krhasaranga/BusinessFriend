import type { FastifyReply, FastifyRequest } from 'fastify';
import type { UserRole } from '@businessfriend/shared';

export interface AuthUser {
  userId: string;
  producerId: string;
  role: UserRole;
  name: string;
}

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: AuthUser;
    user: AuthUser;
  }
}

export async function authenticate(request: FastifyRequest, reply: FastifyReply) {
  try {
    await request.jwtVerify();
  } catch {
    return reply.status(401).send({ error: 'Unauthorized' });
  }
}

export function requireRoles(...allowed: UserRole[]) {
  return async function roleGuard(request: FastifyRequest, reply: FastifyReply) {
    await authenticate(request, reply);
    if (reply.sent) return;
    if (!allowed.includes(request.user.role)) {
      return reply.status(403).send({ error: `Access denied. Required role: ${allowed.join(' or ')}` });
    }
  };
}

export const requireSuperAdmin = requireRoles('SUPER_ADMIN');
export const requireAdmin = requireRoles('SUPER_ADMIN', 'ADMIN', 'MANAGER');
export const requireProducerOrManager = requireRoles('SUPER_ADMIN', 'ADMIN', 'MANAGER', 'PRODUCER');
