import React, { useEffect, useState } from 'react';
import { NativeModules } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import type { RecordPaymentInput, SyncDeliveryInput } from '@businessfriend/shared';
import {
  cacheCatalog,
  clearSavedSession,
  flushOutbox,
  getCachedItems,
  getCachedOutlets,
  getLocalBillsByOutlet,
  getPendingOutboxCount,
  getSavedSession,
  initDb,
  queueDelivery,
  queuePayment,
  saveLocalBill,
  saveSession,
  type CachedItem,
  type CachedOutlet,
} from './src/db/sqlite';
import type { PrintableBill } from './src/utils/billShare';
import { LoginScreen, type RiderSession } from './src/screens/LoginScreen';
import { RouteScreen, type RiderBagItem } from './src/screens/RouteScreen';
import { DeliveryScreen } from './src/screens/DeliveryScreen';
import { ProductionScreen } from './src/screens/ProductionScreen';

function resolveApiBase(): string {
  if (process.env.EXPO_PUBLIC_API_URL) {
    return process.env.EXPO_PUBLIC_API_URL;
  }
  const scriptURL: string | undefined = NativeModules.SourceCode?.scriptURL;
  const match = scriptURL?.match(/^https?:\/\/([^/:]+)/);
  if (match?.[1]) {
    return `http://${match[1]}:4000`;
  }
  return 'http://localhost:4000';
}

const API_BASE = resolveApiBase();

export default function App() {
  const [session, setSession] = useState<RiderSession | null>(null);
  const [items, setItems] = useState<CachedItem[]>([]);
  const [outlets, setOutlets] = useState<CachedOutlet[]>([]);
  const [bagStock, setBagStock] = useState<RiderBagItem[]>([]);
  const [deliveredOutletIds, setDeliveredOutletIds] = useState<Set<string>>(new Set());
  const [localBills, setLocalBills] = useState<Map<string, PrintableBill>>(new Map());
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [selectedOutlet, setSelectedOutlet] = useState<CachedOutlet | null>(null);
  const [managerDeliveryMode, setManagerDeliveryMode] = useState(false);

  useEffect(() => {
    (async () => {
      await initDb();
      const saved = await getSavedSession<RiderSession>();
      if (saved) {
        setSession(saved);
        await syncWithServer(saved);
      }
    })();
  }, []);

  async function syncWithServer(activeSession: RiderSession) {
    try {
      await flushOutbox(API_BASE, activeSession.token);

      const headers = { Authorization: `Bearer ${activeSession.token}` };
      const [itemsRes, outletsRes, stockRes] = await Promise.all([
        fetch(`${API_BASE}/api/items`, { headers }),
        fetch(`${API_BASE}/api/outlets`, { headers }),
        fetch(`${API_BASE}/api/dispatches/rider/today`, { headers }),
      ]);

      if (itemsRes.ok && outletsRes.ok) {
        const itemsData = await itemsRes.json();
        const outletsData = await outletsRes.json();
        await cacheCatalog(itemsData.items, outletsData.outlets);
      }
      if (stockRes.ok) {
        const stockData = await stockRes.json();
        setBagStock(stockData.stock);
      }
    } catch {
      // Offline: fall back to SQLite cache
    }

    const [cachedItems, cachedOutlets, pending, bills] = await Promise.all([
      getCachedItems(),
      getCachedOutlets(),
      getPendingOutboxCount(),
      getLocalBillsByOutlet(),
    ]);
    setItems(cachedItems);
    setOutlets(cachedOutlets);
    setPendingSyncCount(pending);
    setLocalBills(bills);
  }

  async function handleLogin(newSession: RiderSession) {
    setSession(newSession);
    await saveSession(newSession);
    await syncWithServer(newSession);
  }

  async function handleSignOut() {
    await clearSavedSession();
    setManagerDeliveryMode(false);
    setSelectedOutlet(null);
    setSession(null);
  }

  async function handleSaveDelivery(payload: SyncDeliveryInput, bill: PrintableBill) {
    await queueDelivery(payload);
    await saveLocalBill(payload.outletId, bill);
    setDeliveredOutletIds((prev) => new Set([...prev, payload.outletId]));
    setLocalBills(await getLocalBillsByOutlet());
    setPendingSyncCount(await getPendingOutboxCount());

    if (session) {
      await syncWithServer(session);
    }
  }

  async function handleCollectPayment(payments: RecordPaymentInput[]) {
    for (const payment of payments) {
      await queuePayment(payment);
    }
    setPendingSyncCount(await getPendingOutboxCount());
    if (session) {
      await syncWithServer(session);
    }
  }

  if (!session) {
    return (
      <>
        <StatusBar style="dark" />
        <LoginScreen apiBase={API_BASE} onLogin={handleLogin} />
      </>
    );
  }

  const isProducerOrManager =
    session.user.role === 'PRODUCER' ||
    session.user.role === 'MANAGER' ||
    session.user.role === 'ADMIN' ||
    session.user.role === 'SUPER_ADMIN';

  if (isProducerOrManager && !managerDeliveryMode) {
    return (
      <>
        <StatusBar style="dark" />
        <ProductionScreen
          apiBase={API_BASE}
          token={session.token}
          userName={session.user.name}
          role={session.user.role}
          currencySymbol={session.user.currencySymbol}
          items={items}
          onRefreshItems={() => syncWithServer(session)}
          onOpenDeliveries={
            session.user.role === 'SUPER_ADMIN' ||
            session.user.role === 'ADMIN' ||
            session.user.role === 'MANAGER'
              ? () => setManagerDeliveryMode(true)
              : undefined
          }
          onSignOut={handleSignOut}
        />
      </>
    );
  }

  if (selectedOutlet) {
    return (
      <>
        <StatusBar style="dark" />
        <DeliveryScreen
          outlet={selectedOutlet}
          items={items}
          producerName={session.user.producerName}
          riderName={session.user.name}
          currencySymbol={session.user.currencySymbol}
          onBack={() => setSelectedOutlet(null)}
          onSaveDelivery={handleSaveDelivery}
          onCollectPayment={handleCollectPayment}
        />
      </>
    );
  }

  return (
    <>
      <StatusBar style="dark" />
      <RouteScreen
        riderId={session.user.id}
        riderName={session.user.name}
        currencySymbol={session.user.currencySymbol}
        outlets={outlets}
        deliveredOutletIds={deliveredOutletIds}
        localBills={localBills}
        bagStock={bagStock}
        pendingSyncCount={pendingSyncCount}
        onSyncNow={() => syncWithServer(session)}
        onSelectOutlet={setSelectedOutlet}
        onSignOut={handleSignOut}
      />
    </>
  );
}
