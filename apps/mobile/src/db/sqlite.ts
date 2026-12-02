import * as SQLite from 'expo-sqlite';
import type { RecordPaymentInput, SyncDeliveryInput } from '@businessfriend/shared';
import type { PrintableBill } from '../utils/billShare';

export interface CachedItem {
  id: string;
  name: string;
  unit: string;
  defaultPriceCents: number;
  allowReturns: number;
}

export interface CachedOutlet {
  id: string;
  name: string;
  phone: string | null;
  address: string | null;
  assignedRiderId: string | null;
  routeOrder: number;
  creditBalanceCents: number;
  customPricesJson: string;
}

export interface OutboxRow {
  clientMutationId: string;
  payloadJson: string;
  createdAt: string;
}

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export function getDb() {
  if (!dbPromise) {
    dbPromise = SQLite.openDatabaseAsync('businessfriend.db');
  }
  return dbPromise;
}

export async function initDb() {
  const db = await getDb();
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS items (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      unit TEXT NOT NULL,
      defaultPriceCents INTEGER NOT NULL,
      allowReturns INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS outlets (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      phone TEXT,
      address TEXT,
      assignedRiderId TEXT,
      routeOrder INTEGER NOT NULL,
      creditBalanceCents INTEGER NOT NULL,
      customPricesJson TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS outbox (
      clientMutationId TEXT PRIMARY KEY,
      payloadJson TEXT NOT NULL,
      createdAt TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS payment_outbox (
      id TEXT PRIMARY KEY,
      payloadJson TEXT NOT NULL,
      createdAt TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS local_bills (
      outletId TEXT PRIMARY KEY,
      billJson TEXT NOT NULL,
      createdAt TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS session (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      sessionJson TEXT NOT NULL
    );
  `);
}

export async function cacheCatalog(
  items: { id: string; name: string; unit: string; defaultPriceCents: number; allowReturns: boolean }[],
  outlets: {
    id: string;
    name: string;
    phone: string | null;
    address: string | null;
    assignedRiderId: string | null;
    routeOrder: number;
    creditBalanceCents: number;
    customPrices: { itemId: string; customPriceCents: number }[];
  }[],
) {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM items');
    for (const item of items) {
      await db.runAsync(
        'INSERT INTO items (id, name, unit, defaultPriceCents, allowReturns) VALUES (?, ?, ?, ?, ?)',
        [item.id, item.name, item.unit, item.defaultPriceCents, item.allowReturns ? 1 : 0],
      );
    }

    await db.runAsync('DELETE FROM outlets');
    for (const o of outlets) {
      await db.runAsync(
        'INSERT INTO outlets (id, name, phone, address, assignedRiderId, routeOrder, creditBalanceCents, customPricesJson) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [
          o.id,
          o.name,
          o.phone,
          o.address,
          o.assignedRiderId,
          o.routeOrder,
          o.creditBalanceCents,
          JSON.stringify(o.customPrices),
        ],
      );
    }
  });
}

export async function getCachedItems(): Promise<CachedItem[]> {
  const db = await getDb();
  return db.getAllAsync<CachedItem>('SELECT * FROM items ORDER BY name ASC');
}

export async function getCachedOutlets(): Promise<CachedOutlet[]> {
  const db = await getDb();
  return db.getAllAsync<CachedOutlet>('SELECT * FROM outlets ORDER BY routeOrder ASC, name ASC');
}

export async function queueDelivery(payload: SyncDeliveryInput) {
  const db = await getDb();
  await db.runAsync(
    'INSERT OR REPLACE INTO outbox (clientMutationId, payloadJson, createdAt) VALUES (?, ?, ?)',
    [payload.clientMutationId, JSON.stringify(payload), new Date().toISOString()],
  );
}

export async function queuePayment(payload: RecordPaymentInput) {
  const db = await getDb();
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  await db.runAsync(
    'INSERT INTO payment_outbox (id, payloadJson, createdAt) VALUES (?, ?, ?)',
    [id, JSON.stringify(payload), new Date().toISOString()],
  );
}

export async function saveLocalBill(outletId: string, bill: PrintableBill) {
  const db = await getDb();
  await db.runAsync(
    'INSERT OR REPLACE INTO local_bills (outletId, billJson, createdAt) VALUES (?, ?, ?)',
    [outletId, JSON.stringify(bill), new Date().toISOString()],
  );
}

export async function getLocalBillsByOutlet(): Promise<Map<string, PrintableBill>> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ outletId: string; billJson: string }>(
    'SELECT outletId, billJson FROM local_bills',
  );
  return new Map(rows.map((r) => [r.outletId, JSON.parse(r.billJson) as PrintableBill]));
}

export async function saveSession<T>(session: T) {
  const db = await getDb();
  await db.runAsync(
    'INSERT OR REPLACE INTO session (id, sessionJson) VALUES (1, ?)',
    [JSON.stringify(session)],
  );
}

export async function getSavedSession<T>(): Promise<T | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ sessionJson: string }>(
    'SELECT sessionJson FROM session WHERE id = 1',
  );
  return row ? (JSON.parse(row.sessionJson) as T) : null;
}

export async function clearSavedSession() {
  const db = await getDb();
  await db.runAsync('DELETE FROM session WHERE id = 1');
}

export async function getPendingOutboxCount(): Promise<number> {
  const db = await getDb();
  const dRow = await db.getFirstAsync<{ count: number }>('SELECT COUNT(*) as count FROM outbox');
  const pRow = await db.getFirstAsync<{ count: number }>('SELECT COUNT(*) as count FROM payment_outbox');
  return (dRow?.count ?? 0) + (pRow?.count ?? 0);
}

export async function flushOutbox(apiBase: string, token: string): Promise<number> {
  const db = await getDb();
  const pending = await db.getAllAsync<OutboxRow>('SELECT * FROM outbox ORDER BY createdAt ASC');
  let synced = 0;

  for (const row of pending) {
    try {
      const res = await fetch(`${apiBase}/api/deliveries/sync`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: row.payloadJson,
      });
      if (res.ok) {
        await db.runAsync('DELETE FROM outbox WHERE clientMutationId = ?', [row.clientMutationId]);
        synced += 1;
      }
    } catch {
      break;
    }
  }

  const pendingPayments = await db.getAllAsync<{ id: string; payloadJson: string }>(
    'SELECT id, payloadJson FROM payment_outbox ORDER BY createdAt ASC',
  );
  for (const row of pendingPayments) {
    try {
      const res = await fetch(`${apiBase}/api/payments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: row.payloadJson,
      });
      if (res.ok) {
        await db.runAsync('DELETE FROM payment_outbox WHERE id = ?', [row.id]);
        synced += 1;
      }
    } catch {
      break;
    }
  }

  return synced;
}
