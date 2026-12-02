import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { buildApp } from '../app.js';
import { prisma } from '../lib/prisma.js';

const hasDb = Boolean(process.env.DATABASE_URL);

describe('API database integration tests', { skip: !hasDb }, () => {
  const app = buildApp();
  let producerId = '';
  let adminToken = '';
  let riderToken = '';
  let riderId = '';
  let itemId = '';
  let outletId = '';

  before(async () => {
    const producer = await prisma.producer.create({
      data: { name: 'Integration Test Kitchen', currencySymbol: 'Rs.' },
    });
    producerId = producer.id;

    const pinHash = await bcrypt.hash('9999', 10);
    await prisma.user.create({
      data: {
        producerId,
        role: 'ADMIN',
        name: 'Test Admin',
        phone: '0709990001',
        pinHash,
      },
    });
    const rider = await prisma.user.create({
      data: {
        producerId,
        role: 'RIDER',
        name: 'Test Rider',
        phone: '0709990002',
        pinHash,
      },
    });
    riderId = rider.id;

    const adminLogin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { phone: '0709990001', pin: '9999' },
    });
    assert.equal(adminLogin.statusCode, 200);
    adminToken = adminLogin.json().token;

    const riderLogin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { phone: '0709990002', pin: '9999' },
    });
    assert.equal(riderLogin.statusCode, 200);
    riderToken = riderLogin.json().token;
  });

  after(async () => {
    if (producerId) {
      await prisma.delivery.deleteMany({ where: { producerId } });
      await prisma.payment.deleteMany({ where: { producerId } });
      await prisma.producer.delete({ where: { id: producerId } });
    }
    await app.close();
    await prisma.$disconnect();
  });

  it('creates item, outlet, custom price, and dispatches stock', async () => {
    const itemRes = await app.inject({
      method: 'POST',
      url: '/api/items',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { name: 'Test Cake', unit: 'slice', defaultPriceCents: 25000, allowReturns: true },
    });
    assert.equal(itemRes.statusCode, 201);
    itemId = itemRes.json().item.id;

    const outletRes = await app.inject({
      method: 'POST',
      url: '/api/outlets',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { name: 'Test Shop', assignedRiderId: riderId, routeOrder: 1 },
    });
    assert.equal(outletRes.statusCode, 201);
    outletId = outletRes.json().outlet.id;

    const priceRes = await app.inject({
      method: 'PUT',
      url: '/api/outlets/prices',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { outletId, itemId, customPriceCents: 20000 },
    });
    assert.equal(priceRes.statusCode, 200);

    const today = new Date().toISOString().slice(0, 10);
    const dispRes = await app.inject({
      method: 'POST',
      url: '/api/dispatches',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: [{ date: today, riderId, itemId, dispatchedQty: 20 }],
    });
    assert.equal(dispRes.statusCode, 200);
  });

  it('syncs offline delivery idempotently with custom price, returns, and credit balance', async () => {
    const mutationId = `test-mut-${Date.now()}`;
    const payload = {
      clientMutationId: mutationId,
      outletId,
      deliveredAt: new Date().toISOString(),
      items: [{ itemId, deliveredQty: 10, returnedQty: 2 }], // 8 * 20000 = 160000
      paidCashCents: 100000,
      paidTransferCents: 0,
    };

    const first = await app.inject({
      method: 'POST',
      url: '/api/deliveries/sync',
      headers: { authorization: `Bearer ${riderToken}` },
      payload,
    });
    assert.equal(first.statusCode, 201);
    assert.equal(first.json().deduplicated, false);
    assert.equal(first.json().delivery.netTotalCents, 160000);
    assert.equal(first.json().delivery.newBalanceCents, 60000);

    // Replay same offline mutation: must deduplicate and not double-charge
    const replay = await app.inject({
      method: 'POST',
      url: '/api/deliveries/sync',
      headers: { authorization: `Bearer ${riderToken}` },
      payload,
    });
    assert.equal(replay.statusCode, 200);
    assert.equal(replay.json().deduplicated, true);
  });

  it('closes end-of-day reconciliation and computes zero variance', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const closeRes = await app.inject({
      method: 'POST',
      url: '/api/reconciliation/close',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        riderId,
        date: today,
        actualCashCents: 100000,
        leftoverFreshByItem: [{ itemId, leftoverFreshQty: 10 }],
      },
    });
    assert.equal(closeRes.statusCode, 200);
    assert.equal(closeRes.json().reconciliation.expectedCashCents, 100000);
    assert.equal(closeRes.json().reconciliation.status, 'RECONCILED');

    const dailyRes = await app.inject({
      method: 'GET',
      url: `/api/reconciliation/daily?date=${today}`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    assert.equal(dailyRes.statusCode, 200);
    const summary = dailyRes.json().summaries[0];
    assert.equal(summary.items[0].varianceQty, 0);
    assert.equal(summary.items[0].returnedSpoiledQty, 2);
  });

  it('enforces RBAC: PRODUCER can log batches but cannot dispatch or reconcile', async () => {
    const createProdRes = await app.inject({
      method: 'POST',
      url: '/api/riders',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { name: 'Kitchen Cook', phone: '0709990003', pin: '5555', role: 'PRODUCER' },
    });
    assert.equal(createProdRes.statusCode, 201);

    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { phone: '0709990003', pin: '5555' },
    });
    const producerToken = loginRes.json().token;
    const today = new Date().toISOString().slice(0, 10);

    const batchRes = await app.inject({
      method: 'POST',
      url: '/api/batches',
      headers: { authorization: `Bearer ${producerToken}` },
      payload: [{ date: today, itemId, preparedQty: 45 }],
    });
    assert.equal(batchRes.statusCode, 200);

    const dispForbidden = await app.inject({
      method: 'POST',
      url: '/api/dispatches',
      headers: { authorization: `Bearer ${producerToken}` },
      payload: [{ date: today, riderId, itemId, dispatchedQty: 10 }],
    });
    assert.equal(dispForbidden.statusCode, 403);

    const recForbidden = await app.inject({
      method: 'GET',
      url: `/api/reconciliation/daily?date=${today}`,
      headers: { authorization: `Bearer ${producerToken}` },
    });
    assert.equal(recForbidden.statusCode, 403);
  });

  it('allows SUPER_ADMIN to create and switch Business Accounts while blocking ADMIN', async () => {
    const adminForbidden = await app.inject({
      method: 'GET',
      url: '/api/platform/businesses',
      headers: { authorization: `Bearer ${adminToken}` },
    });
    assert.equal(adminForbidden.statusCode, 403);

    const saRes = await app.inject({
      method: 'POST',
      url: '/api/riders',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { name: 'Platform Owner', phone: '0709990009', pin: '0000', role: 'SUPER_ADMIN' },
    });
    assert.equal(saRes.statusCode, 201);

    const saLogin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { phone: '0709990009', pin: '0000' },
    });
    const saToken = saLogin.json().token;

    const createBiz = await app.inject({
      method: 'POST',
      url: '/api/platform/businesses',
      headers: { authorization: `Bearer ${saToken}` },
      payload: {
        name: 'Second Bakery',
        currencySymbol: 'Rs.',
        adminName: 'Second Owner',
        adminPhone: '0709990010',
        adminPin: '1234',
      },
    });
    assert.equal(createBiz.statusCode, 201);
    const bizId = createBiz.json().business.id;

    const switchRes = await app.inject({
      method: 'POST',
      url: `/api/platform/businesses/${bizId}/switch`,
      headers: { authorization: `Bearer ${saToken}` },
      payload: {},
    });
    assert.equal(switchRes.statusCode, 200);
    assert.equal(switchRes.json().business.id, bizId);

    // Clean up second business
    await prisma.producer.delete({ where: { id: bizId } });
  });
});
