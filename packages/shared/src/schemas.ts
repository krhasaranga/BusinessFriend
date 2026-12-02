import { z } from 'zod';

export const UserRoleSchema = z.enum(['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'PRODUCER', 'RIDER']);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const PaymentMethodSchema = z.enum(['CASH', 'TRANSFER']);
export type PaymentMethod = z.infer<typeof PaymentMethodSchema>;

export const ReconciliationStatusSchema = z.enum(['PENDING', 'RECONCILED']);
export type ReconciliationStatus = z.infer<typeof ReconciliationStatusSchema>;

export const CreateItemSchema = z.object({
  name: z.string().min(1).max(120),
  unit: z.string().min(1).max(40).default('piece'),
  defaultPriceCents: z.number().int().nonnegative(),
  allowReturns: z.boolean().default(true),
});
export type CreateItemInput = z.infer<typeof CreateItemSchema>;

export const UpdateItemSchema = CreateItemSchema.partial().extend({
  isActive: z.boolean().optional(),
});
export type UpdateItemInput = z.infer<typeof UpdateItemSchema>;

export const CreateOutletSchema = z.object({
  name: z.string().min(1).max(160),
  phone: z.string().min(5).max(30).optional(),
  address: z.string().max(300).optional(),
  assignedRiderId: z.string().uuid().nullable().optional(),
  routeOrder: z.number().int().nonnegative().default(0),
});
export type CreateOutletInput = z.infer<typeof CreateOutletSchema>;

export const UpdateOutletSchema = CreateOutletSchema.partial();
export type UpdateOutletInput = z.infer<typeof UpdateOutletSchema>;

export const CreateBusinessSchema = z.object({
  name: z.string().min(1).max(160),
  currencySymbol: z.string().min(1).max(10).default('Rs.'),
  adminName: z.string().min(1).max(120),
  adminPhone: z.string().min(4).max(30),
  adminPin: z.string().min(4).max(12),
});
export type CreateBusinessInput = z.infer<typeof CreateBusinessSchema>;

export const UpdateBusinessSchema = z.object({
  name: z.string().min(1).max(160).optional(),
  currencySymbol: z.string().min(1).max(10).optional(),
  isActive: z.boolean().optional(),
});
export type UpdateBusinessInput = z.infer<typeof UpdateBusinessSchema>;

export const CreateRiderSchema = z.object({
  name: z.string().min(1).max(120),
  phone: z.string().min(4).max(30),
  pin: z.string().min(4).max(12),
  role: UserRoleSchema.default('RIDER'),
});
export type CreateRiderInput = z.infer<typeof CreateRiderSchema>;

export const UpsertOutletPriceSchema = z.object({
  outletId: z.string().uuid(),
  itemId: z.string().uuid(),
  customPriceCents: z.number().int().nonnegative(),
});
export type UpsertOutletPriceInput = z.infer<typeof UpsertOutletPriceSchema>;

export const DailyBatchEntrySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  itemId: z.string().uuid(),
  preparedQty: z.number().int().nonnegative(),
});
export type DailyBatchEntryInput = z.infer<typeof DailyBatchEntrySchema>;

export const RiderDispatchEntrySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  riderId: z.string().uuid(),
  itemId: z.string().uuid(),
  dispatchedQty: z.number().int().nonnegative(),
});
export type RiderDispatchEntryInput = z.infer<typeof RiderDispatchEntrySchema>;

export const DeliveryLineItemInputSchema = z.object({
  itemId: z.string().uuid(),
  deliveredQty: z.number().int().nonnegative(),
  returnedQty: z.number().int().nonnegative().default(0),
});
export type DeliveryLineItemInput = z.infer<typeof DeliveryLineItemInputSchema>;

export const SyncDeliverySchema = z.object({
  clientMutationId: z.string().min(8).max(128),
  outletId: z.string().uuid(),
  deliveredAt: z.string().datetime(),
  items: z.array(DeliveryLineItemInputSchema).min(1),
  paidCashCents: z.number().int().nonnegative().default(0),
  paidTransferCents: z.number().int().nonnegative().default(0),
  transferReference: z.string().max(120).optional(),
});
export type SyncDeliveryInput = z.infer<typeof SyncDeliverySchema>;

export const RecordPaymentSchema = z.object({
  outletId: z.string().uuid(),
  method: PaymentMethodSchema,
  amountCents: z.number().int().positive(),
  referenceNote: z.string().max(200).optional(),
});
export type RecordPaymentInput = z.infer<typeof RecordPaymentSchema>;

export const CloseReconciliationSchema = z.object({
  riderId: z.string().uuid(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  actualCashCents: z.number().int().nonnegative(),
  leftoverFreshByItem: z.array(
    z.object({
      itemId: z.string().uuid(),
      leftoverFreshQty: z.number().int().nonnegative(),
    }),
  ),
  notes: z.string().max(500).optional(),
});
export type CloseReconciliationInput = z.infer<typeof CloseReconciliationSchema>;
