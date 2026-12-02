import React, { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { formatMoney, type UserRole } from '@businessfriend/shared';
import type { CachedItem } from '../db/sqlite';
import { QuantityStepper } from '../components/QuantityStepper';
import { ScreenHeader } from '../components/ScreenHeader';
import { SegmentedTabs } from '../components/SegmentedTabs';

interface RiderInfo {
  id: string;
  name: string;
  phone: string;
}

interface RiderSummary {
  rider: { id: string; name: string };
  deliveryCount: number;
  totalSalesCents: number;
  expectedCashCents: number;
  transferCollectedCents: number;
  creditGivenCents: number;
  status: string;
}

interface ProductionScreenProps {
  apiBase: string;
  token: string;
  userName: string;
  role: UserRole;
  currencySymbol: string;
  items: CachedItem[];
  onRefreshItems: () => Promise<void>;
  onOpenDeliveries?: () => void;
  onSignOut: () => void;
}

export function ProductionScreen({
  apiBase,
  token,
  userName,
  role,
  currencySymbol,
  items,
  onRefreshItems,
  onOpenDeliveries,
  onSignOut,
}: ProductionScreenProps) {
  const isManager = role === 'SUPER_ADMIN' || role === 'ADMIN' || role === 'MANAGER';
  const [tab, setTab] = useState<'PRODUCTION' | 'DISPATCH' | 'SUMMARY'>('PRODUCTION');
  const [date] = useState(() => new Date().toISOString().slice(0, 10));

  const [batchQty, setBatchQty] = useState<Record<string, number>>({});
  const [dispatchedTotals, setDispatchedTotals] = useState<Record<string, number>>({});
  const [riders, setRiders] = useState<RiderInfo[]>([]);
  const [selectedRiderId, setSelectedRiderId] = useState<string>('');
  const [dispatchQty, setDispatchQty] = useState<Record<string, number>>({});
  const [summaries, setSummaries] = useState<RiderSummary[]>([]);
  const [saving, setSaving] = useState(false);

  // Add item form (Manager/Admin only)
  const [newItemName, setNewItemName] = useState('');
  const [newItemUnit, setNewItemUnit] = useState('slice');
  const [newItemPrice, setNewItemPrice] = useState('');

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    const headers = { Authorization: `Bearer ${token}` };
    try {
      const [batchRes, dispRes] = await Promise.all([
        fetch(`${apiBase}/api/batches?date=${date}`, { headers }),
        fetch(`${apiBase}/api/dispatches?date=${date}`, { headers }),
      ]);

      if (batchRes.ok) {
        const bData = (await batchRes.json()) as {
          batches: { itemId: string; preparedQty: number }[];
        };
        const map: Record<string, number> = {};
        for (const b of bData.batches) map[b.itemId] = b.preparedQty;
        setBatchQty(map);
      }

      if (dispRes.ok) {
        const dData = (await dispRes.json()) as {
          dispatches: { riderId: string; itemId: string; dispatchedQty: number }[];
        };
        const totals: Record<string, number> = {};
        const perRider: Record<string, number> = {};
        for (const d of dData.dispatches) {
          totals[d.itemId] = (totals[d.itemId] ?? 0) + d.dispatchedQty;
          perRider[`${d.riderId}:${d.itemId}`] = d.dispatchedQty;
        }
        setDispatchedTotals(totals);
        setDispatchQty(perRider);
      }

      if (isManager) {
        const [ridersRes, recRes] = await Promise.all([
          fetch(`${apiBase}/api/riders`, { headers }),
          fetch(`${apiBase}/api/reconciliation/daily?date=${date}`, { headers }),
        ]);
        if (ridersRes.ok) {
          const rData = (await ridersRes.json()) as { riders: RiderInfo[] };
          setRiders(rData.riders);
          if (!selectedRiderId && rData.riders.length > 0) {
            setSelectedRiderId(rData.riders[0].id);
          }
        }
        if (recRes.ok) {
          const recData = (await recRes.json()) as { summaries: RiderSummary[] };
          setSummaries(recData.summaries);
        }
      }
    } catch {
      Alert.alert('Connection Error', 'Could not load today’s production data.');
    }
  }

  async function saveProduction() {
    setSaving(true);
    try {
      const payload = items.map((item) => ({
        date,
        itemId: item.id,
        preparedQty: batchQty[item.id] ?? 0,
      }));
      const res = await fetch(`${apiBase}/api/batches`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        Alert.alert('Error', 'Failed to save production quantities.');
        return;
      }
      Alert.alert('Saved', 'Daily production quantities updated.');
      await loadData();
    } finally {
      setSaving(false);
    }
  }

  async function saveDispatch() {
    if (!selectedRiderId) return;
    setSaving(true);
    try {
      const payload = items.map((item) => ({
        date,
        riderId: selectedRiderId,
        itemId: item.id,
        dispatchedQty: dispatchQty[`${selectedRiderId}:${item.id}`] ?? 0,
      }));
      const res = await fetch(`${apiBase}/api/dispatches`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        Alert.alert('Error', 'Failed to assign rider stock.');
        return;
      }
      Alert.alert('Assigned', 'Rider morning stock updated.');
      await loadData();
    } finally {
      setSaving(false);
    }
  }

  async function handleAddItem() {
    if (!newItemName.trim() || !newItemPrice) return;
    setSaving(true);
    try {
      const res = await fetch(`${apiBase}/api/items`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: newItemName.trim(),
          unit: newItemUnit.trim() || 'piece',
          defaultPriceCents: Math.round(Number(newItemPrice) * 100),
          allowReturns: true,
        }),
      });
      if (res.ok) {
        setNewItemName('');
        setNewItemPrice('');
        await onRefreshItems();
        Alert.alert('Added', 'New food item added to catalog.');
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.container}>
      <ScreenHeader
        title={userName}
        subtitle={`Role: ${role} · ${date}`}
        rightActions={
          <>
            {isManager && onOpenDeliveries && (
              <TouchableOpacity style={styles.secondaryBtn} onPress={onOpenDeliveries}>
                <Text style={styles.secondaryBtnText}>Deliveries</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={styles.outBtn} onPress={onSignOut}>
              <Text style={styles.outBtnText}>Exit</Text>
            </TouchableOpacity>
          </>
        }
      />

      {isManager && (
        <SegmentedTabs
          options={[
            { key: 'PRODUCTION', label: 'Production' },
            { key: 'DISPATCH', label: 'Dispatch' },
            { key: 'SUMMARY', label: 'Summary' },
          ]}
          activeKey={tab}
          onChange={setTab}
        />
      )}

      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        {tab === 'PRODUCTION' && (
          <>
            <Text style={styles.sectionTitle}>Daily Prepared Quantities</Text>
            {items.map((item) => {
              const qty = batchQty[item.id] ?? 0;
              const disp = dispatchedTotals[item.id] ?? 0;
              return (
                <View key={item.id} style={styles.card}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemName}>{item.name}</Text>
                    <Text style={styles.itemMeta}>
                      {formatMoney(item.defaultPriceCents, currencySymbol)} / {item.unit} · Dispatched: {disp}
                    </Text>
                  </View>
                  <QuantityStepper
                    value={qty}
                    inputMinWidth={44}
                    onChange={(next) => setBatchQty({ ...batchQty, [item.id]: next })}
                  />
                </View>
              );
            })}

            <TouchableOpacity style={styles.primaryBtn} onPress={saveProduction} disabled={saving}>
              <Text style={styles.primaryBtnText}>{saving ? 'Saving...' : 'Save Daily Production'}</Text>
            </TouchableOpacity>

            {isManager && (
              <View style={styles.addCard}>
                <Text style={styles.sectionTitle}>Add New Food Item</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Item name (e.g., Mango Jam 250g)"
                  value={newItemName}
                  onChangeText={setNewItemName}
                />
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    placeholder="Unit (slice, jar)"
                    value={newItemUnit}
                    onChangeText={setNewItemUnit}
                  />
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    placeholder="Price (Rs.)"
                    keyboardType="decimal-pad"
                    value={newItemPrice}
                    onChangeText={setNewItemPrice}
                  />
                </View>
                <TouchableOpacity style={styles.secondaryBtnFull} onPress={handleAddItem} disabled={saving}>
                  <Text style={styles.secondaryBtnText}>Add Item to Catalog</Text>
                </TouchableOpacity>
              </View>
            )}
          </>
        )}

        {isManager && tab === 'DISPATCH' && (
          <>
            <Text style={styles.sectionTitle}>Select Rider</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {riders.map((r) => (
                  <TouchableOpacity
                    key={r.id}
                    style={[styles.riderPill, selectedRiderId === r.id && styles.riderPillActive]}
                    onPress={() => setSelectedRiderId(r.id)}
                  >
                    <Text style={selectedRiderId === r.id ? styles.riderPillTextActive : styles.riderPillText}>
                      {r.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>

            {items.map((item) => {
              const key = `${selectedRiderId}:${item.id}`;
              const qty = dispatchQty[key] ?? 0;
              return (
                <View key={item.id} style={styles.card}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemName}>{item.name}</Text>
                    <Text style={styles.itemMeta}>Prepared today: {batchQty[item.id] ?? 0}</Text>
                  </View>
                  <QuantityStepper
                    value={qty}
                    inputMinWidth={44}
                    onChange={(next) => setDispatchQty({ ...dispatchQty, [key]: next })}
                  />
                </View>
              );
            })}

            <TouchableOpacity style={styles.primaryBtn} onPress={saveDispatch} disabled={saving}>
              <Text style={styles.primaryBtnText}>{saving ? 'Assigning...' : 'Assign Stock to Rider'}</Text>
            </TouchableOpacity>
          </>
        )}

        {isManager && tab === 'SUMMARY' && (
          <>
            <Text style={styles.sectionTitle}>Today&apos;s Rider Summary</Text>
            {summaries.map((s) => (
              <View key={s.rider.id} style={styles.summaryCard}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
                  <Text style={styles.itemName}>{s.rider.name}</Text>
                  <Text style={styles.statusTag}>{s.status}</Text>
                </View>
                <Text style={styles.itemMeta}>
                  Deliveries: {s.deliveryCount} · Total Sales: {formatMoney(s.totalSalesCents, currencySymbol)}
                </Text>
                <Text style={styles.itemMeta}>
                  Cash: {formatMoney(s.expectedCashCents, currencySymbol)} · Transfer:{' '}
                  {formatMoney(s.transferCollectedCents, currencySymbol)} · Credit:{' '}
                  {formatMoney(s.creditGivenCents, currencySymbol)}
                </Text>
              </View>
            ))}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc', paddingTop: 48, paddingHorizontal: 16 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  title: { fontSize: 20, fontWeight: '800', color: '#0f172a' },
  subtitle: { fontSize: 13, color: '#64748b' },
  headerActions: { flexDirection: 'row', gap: 8 },
  secondaryBtn: { backgroundColor: '#fff7ed', borderWidth: 1, borderColor: '#fdba74', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 },
  secondaryBtnFull: { backgroundColor: '#f1f5f9', padding: 14, borderRadius: 10, alignItems: 'center', marginTop: 4 },
  secondaryBtnText: { color: '#0f172a', fontWeight: '700', fontSize: 13 },
  outBtn: { backgroundColor: '#e2e8f0', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 },
  outBtnText: { color: '#0f172a', fontWeight: '600' },
  tabRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  tab: { flex: 1, paddingVertical: 10, borderRadius: 8, backgroundColor: '#e2e8f0', alignItems: 'center' },
  tabActive: { backgroundColor: '#0f172a' },
  tabText: { color: '#334155', fontWeight: '600', fontSize: 13 },
  tabTextActive: { color: '#fff', fontWeight: '700', fontSize: 13 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#0f172a', marginBottom: 10 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 8,
  },
  itemName: { fontSize: 15, fontWeight: '700', color: '#0f172a' },
  itemMeta: { fontSize: 12, color: '#64748b', marginTop: 2 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stepBtn: { backgroundColor: '#e2e8f0', width: 32, height: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  stepBtnText: { fontSize: 18, fontWeight: '700' },
  stepInput: {
    minWidth: 44,
    textAlign: 'center',
    fontWeight: '700',
    fontSize: 15,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 6,
    paddingVertical: 4,
    backgroundColor: '#f8fafc',
  },
  primaryBtn: { backgroundColor: '#ea580c', padding: 15, borderRadius: 10, alignItems: 'center', marginTop: 10 },
  primaryBtnText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  addCard: { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginTop: 20, borderWidth: 1, borderColor: '#e2e8f0' },
  input: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 8, padding: 10, fontSize: 14, marginBottom: 8, backgroundColor: '#fff' },
  riderPill: { backgroundColor: '#e2e8f0', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999 },
  riderPillActive: { backgroundColor: '#ea580c' },
  riderPillText: { color: '#0f172a', fontWeight: '600', fontSize: 13 },
  riderPillTextActive: { color: '#fff', fontWeight: '700', fontSize: 13 },
  summaryCard: { backgroundColor: '#fff', borderRadius: 10, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: '#e2e8f0' },
  statusTag: { fontSize: 12, fontWeight: '700', color: '#ea580c' },
});
