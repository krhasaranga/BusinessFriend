-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'RIDER');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'TRANSFER');

-- CreateEnum
CREATE TYPE "ReconciliationStatus" AS ENUM ('PENDING', 'RECONCILED');

-- CreateTable
CREATE TABLE "Producer" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "currencySymbol" TEXT NOT NULL DEFAULT 'Rs.',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Producer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "producerId" TEXT NOT NULL,
    "role" "UserRole" NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "pinHash" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Item" (
    "id" TEXT NOT NULL,
    "producerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "unit" TEXT NOT NULL DEFAULT 'piece',
    "defaultPriceCents" INTEGER NOT NULL,
    "allowReturns" BOOLEAN NOT NULL DEFAULT true,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RetailOutlet" (
    "id" TEXT NOT NULL,
    "producerId" TEXT NOT NULL,
    "assignedRiderId" TEXT,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "address" TEXT,
    "routeOrder" INTEGER NOT NULL DEFAULT 0,
    "creditBalanceCents" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RetailOutlet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OutletItemPrice" (
    "id" TEXT NOT NULL,
    "outletId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "customPriceCents" INTEGER NOT NULL,

    CONSTRAINT "OutletItemPrice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DailyBatch" (
    "id" TEXT NOT NULL,
    "producerId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "preparedQty" INTEGER NOT NULL,

    CONSTRAINT "DailyBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RiderDispatch" (
    "id" TEXT NOT NULL,
    "producerId" TEXT NOT NULL,
    "riderId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "dispatchedQty" INTEGER NOT NULL,
    "leftoverFreshQty" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "RiderDispatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Delivery" (
    "id" TEXT NOT NULL,
    "producerId" TEXT NOT NULL,
    "clientMutationId" TEXT NOT NULL,
    "riderId" TEXT NOT NULL,
    "outletId" TEXT NOT NULL,
    "deliveredAt" TIMESTAMP(3) NOT NULL,
    "deliveryDate" TEXT NOT NULL,
    "billNumber" TEXT NOT NULL,
    "previousBalanceCents" INTEGER NOT NULL,
    "netTotalCents" INTEGER NOT NULL,
    "paidCashCents" INTEGER NOT NULL DEFAULT 0,
    "paidTransferCents" INTEGER NOT NULL DEFAULT 0,
    "creditDeltaCents" INTEGER NOT NULL,
    "newBalanceCents" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Delivery_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeliveryLineItem" (
    "id" TEXT NOT NULL,
    "deliveryId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "deliveredQty" INTEGER NOT NULL,
    "returnedQty" INTEGER NOT NULL DEFAULT 0,
    "unitPriceCents" INTEGER NOT NULL,
    "lineTotalCents" INTEGER NOT NULL,

    CONSTRAINT "DeliveryLineItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Payment" (
    "id" TEXT NOT NULL,
    "producerId" TEXT NOT NULL,
    "outletId" TEXT NOT NULL,
    "riderId" TEXT,
    "deliveryId" TEXT,
    "method" "PaymentMethod" NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "referenceNote" TEXT,
    "paidAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paymentDate" TEXT NOT NULL,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RiderReconciliation" (
    "id" TEXT NOT NULL,
    "producerId" TEXT NOT NULL,
    "riderId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "expectedCashCents" INTEGER NOT NULL,
    "actualCashCents" INTEGER NOT NULL,
    "status" "ReconciliationStatus" NOT NULL DEFAULT 'PENDING',
    "notes" TEXT,
    "reconciledAt" TIMESTAMP(3),

    CONSTRAINT "RiderReconciliation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "User_phone_idx" ON "User"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "User_producerId_phone_key" ON "User"("producerId", "phone");

-- CreateIndex
CREATE INDEX "Item_producerId_isActive_idx" ON "Item"("producerId", "isActive");

-- CreateIndex
CREATE INDEX "RetailOutlet_producerId_assignedRiderId_routeOrder_idx" ON "RetailOutlet"("producerId", "assignedRiderId", "routeOrder");

-- CreateIndex
CREATE UNIQUE INDEX "OutletItemPrice_outletId_itemId_key" ON "OutletItemPrice"("outletId", "itemId");

-- CreateIndex
CREATE UNIQUE INDEX "DailyBatch_producerId_date_itemId_key" ON "DailyBatch"("producerId", "date", "itemId");

-- CreateIndex
CREATE INDEX "RiderDispatch_producerId_date_riderId_idx" ON "RiderDispatch"("producerId", "date", "riderId");

-- CreateIndex
CREATE UNIQUE INDEX "RiderDispatch_producerId_riderId_date_itemId_key" ON "RiderDispatch"("producerId", "riderId", "date", "itemId");

-- CreateIndex
CREATE INDEX "Delivery_producerId_deliveryDate_riderId_idx" ON "Delivery"("producerId", "deliveryDate", "riderId");

-- CreateIndex
CREATE INDEX "Delivery_producerId_outletId_deliveredAt_idx" ON "Delivery"("producerId", "outletId", "deliveredAt");

-- CreateIndex
CREATE UNIQUE INDEX "Delivery_producerId_clientMutationId_key" ON "Delivery"("producerId", "clientMutationId");

-- CreateIndex
CREATE INDEX "Payment_producerId_paymentDate_riderId_idx" ON "Payment"("producerId", "paymentDate", "riderId");

-- CreateIndex
CREATE UNIQUE INDEX "RiderReconciliation_producerId_riderId_date_key" ON "RiderReconciliation"("producerId", "riderId", "date");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_producerId_fkey" FOREIGN KEY ("producerId") REFERENCES "Producer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Item" ADD CONSTRAINT "Item_producerId_fkey" FOREIGN KEY ("producerId") REFERENCES "Producer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RetailOutlet" ADD CONSTRAINT "RetailOutlet_producerId_fkey" FOREIGN KEY ("producerId") REFERENCES "Producer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RetailOutlet" ADD CONSTRAINT "RetailOutlet_assignedRiderId_fkey" FOREIGN KEY ("assignedRiderId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OutletItemPrice" ADD CONSTRAINT "OutletItemPrice_outletId_fkey" FOREIGN KEY ("outletId") REFERENCES "RetailOutlet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OutletItemPrice" ADD CONSTRAINT "OutletItemPrice_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyBatch" ADD CONSTRAINT "DailyBatch_producerId_fkey" FOREIGN KEY ("producerId") REFERENCES "Producer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyBatch" ADD CONSTRAINT "DailyBatch_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RiderDispatch" ADD CONSTRAINT "RiderDispatch_producerId_fkey" FOREIGN KEY ("producerId") REFERENCES "Producer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RiderDispatch" ADD CONSTRAINT "RiderDispatch_riderId_fkey" FOREIGN KEY ("riderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RiderDispatch" ADD CONSTRAINT "RiderDispatch_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Delivery" ADD CONSTRAINT "Delivery_producerId_fkey" FOREIGN KEY ("producerId") REFERENCES "Producer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Delivery" ADD CONSTRAINT "Delivery_riderId_fkey" FOREIGN KEY ("riderId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Delivery" ADD CONSTRAINT "Delivery_outletId_fkey" FOREIGN KEY ("outletId") REFERENCES "RetailOutlet"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryLineItem" ADD CONSTRAINT "DeliveryLineItem_deliveryId_fkey" FOREIGN KEY ("deliveryId") REFERENCES "Delivery"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryLineItem" ADD CONSTRAINT "DeliveryLineItem_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_producerId_fkey" FOREIGN KEY ("producerId") REFERENCES "Producer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_outletId_fkey" FOREIGN KEY ("outletId") REFERENCES "RetailOutlet"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_riderId_fkey" FOREIGN KEY ("riderId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_deliveryId_fkey" FOREIGN KEY ("deliveryId") REFERENCES "Delivery"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RiderReconciliation" ADD CONSTRAINT "RiderReconciliation_producerId_fkey" FOREIGN KEY ("producerId") REFERENCES "Producer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RiderReconciliation" ADD CONSTRAINT "RiderReconciliation_riderId_fkey" FOREIGN KEY ("riderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
