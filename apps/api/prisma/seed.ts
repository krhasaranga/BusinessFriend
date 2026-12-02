import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const existing = await prisma.producer.findFirst();
  if (existing) {
    // Ensure Producer & Manager demo users exist for existing seeded DB
    const producerPin = await bcrypt.hash('2222', 10);
    const managerPin = await bcrypt.hash('3333', 10);
    await prisma.user.upsert({
      where: { producerId_phone: { producerId: existing.id, phone: '0773333333' } },
      update: {},
      create: {
        producerId: existing.id,
        role: 'PRODUCER',
        name: 'Saman (Kitchen Producer)',
        phone: '0773333333',
        pinHash: producerPin,
      },
    });
    await prisma.user.upsert({
      where: { producerId_phone: { producerId: existing.id, phone: '0774444444' } },
      update: {},
      create: {
        producerId: existing.id,
        role: 'MANAGER',
        name: 'Nadeesha (Manager)',
        phone: '0774444444',
        pinHash: managerPin,
      },
    });
    const superAdminPin = await bcrypt.hash('0000', 10);
    await prisma.user.upsert({
      where: { producerId_phone: { producerId: existing.id, phone: '0775555555' } },
      update: {},
      create: {
        producerId: existing.id,
        role: 'SUPER_ADMIN',
        name: 'Super Admin',
        phone: '0775555555',
        pinHash: superAdminPin,
      },
    });
    console.log('Seed updated with Producer, Manager & Super Admin roles.');
    return;
  }

  const producer = await prisma.producer.create({
    data: {
      name: 'SweetCraft Kitchen',
      currencySymbol: 'Rs.',
    },
  });

  const adminPin = await bcrypt.hash('1234', 10);
  const riderPin = await bcrypt.hash('1111', 10);

  await prisma.user.create({
    data: {
      producerId: producer.id,
      role: 'ADMIN',
      name: 'Owner (Admin)',
      phone: '0770000000',
      pinHash: adminPin,
    },
  });

  const rider1 = await prisma.user.create({
    data: {
      producerId: producer.id,
      role: 'RIDER',
      name: 'Kasun (North Route)',
      phone: '0771111111',
      pinHash: riderPin,
    },
  });

  const rider2 = await prisma.user.create({
    data: {
      producerId: producer.id,
      role: 'RIDER',
      name: 'Nimal (South Route)',
      phone: '0772222222',
      pinHash: riderPin,
    },
  });

  const cake = await prisma.item.create({
    data: {
      producerId: producer.id,
      name: 'Chocolate Cake Slice',
      unit: 'slice',
      defaultPriceCents: 25000,
      allowReturns: true,
    },
  });

  const snack = await prisma.item.create({
    data: {
      producerId: producer.id,
      name: 'Fish Cutlet Pack (4pcs)',
      unit: 'pack',
      defaultPriceCents: 30000,
      allowReturns: true,
    },
  });

  const jam = await prisma.item.create({
    data: {
      producerId: producer.id,
      name: 'Strawberry Jam Jar (250g)',
      unit: 'jar',
      defaultPriceCents: 65000,
      allowReturns: false,
    },
  });

  const pudding = await prisma.item.create({
    data: {
      producerId: producer.id,
      name: 'Caramel Pudding Cup',
      unit: 'cup',
      defaultPriceCents: 20000,
      allowReturns: true,
    },
  });

  const outlet1 = await prisma.retailOutlet.create({
    data: {
      producerId: producer.id,
      assignedRiderId: rider1.id,
      name: 'City Mart Bakery',
      phone: '0711001001',
      address: '12 Main Street',
      routeOrder: 1,
      creditBalanceCents: 150000,
    },
  });

  await prisma.retailOutlet.create({
    data: {
      producerId: producer.id,
      assignedRiderId: rider1.id,
      name: 'Green Leaf Cafe',
      phone: '0712002002',
      address: '45 Park Road',
      routeOrder: 2,
      creditBalanceCents: 0,
    },
  });

  await prisma.retailOutlet.create({
    data: {
      producerId: producer.id,
      assignedRiderId: rider2.id,
      name: 'Sunrise Mini-Mart',
      phone: '0713003003',
      address: '88 Station Avenue',
      routeOrder: 1,
      creditBalanceCents: 50000,
    },
  });

  // Custom wholesale price for City Mart Bakery on Chocolate Cake Slice
  await prisma.outletItemPrice.create({
    data: {
      outletId: outlet1.id,
      itemId: cake.id,
      customPriceCents: 22500,
    },
  });

  const today = new Date().toISOString().slice(0, 10);

  await prisma.dailyBatch.createMany({
    data: [
      { producerId: producer.id, date: today, itemId: cake.id, preparedQty: 50 },
      { producerId: producer.id, date: today, itemId: snack.id, preparedQty: 40 },
      { producerId: producer.id, date: today, itemId: jam.id, preparedQty: 20 },
      { producerId: producer.id, date: today, itemId: pudding.id, preparedQty: 30 },
    ],
  });

  await prisma.riderDispatch.createMany({
    data: [
      { producerId: producer.id, riderId: rider1.id, date: today, itemId: cake.id, dispatchedQty: 30 },
      { producerId: producer.id, riderId: rider1.id, date: today, itemId: snack.id, dispatchedQty: 20 },
      { producerId: producer.id, riderId: rider1.id, date: today, itemId: jam.id, dispatchedQty: 10 },
      { producerId: producer.id, riderId: rider2.id, date: today, itemId: cake.id, dispatchedQty: 20 },
      { producerId: producer.id, riderId: rider2.id, date: today, itemId: pudding.id, dispatchedQty: 25 },
    ],
  });

  console.log('Seed completed for SweetCraft Kitchen.');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
