import React, { useState } from 'react';
import { FlatList, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { formatMoney } from '@businessfriend/shared';
import type { CachedOutlet } from '../db/sqlite';
import { shareOutletBillPdf, type PrintableBill } from '../utils/billShare';
import { ScreenHeader } from '../components/ScreenHeader';
import { SegmentedTabs } from '../components/SegmentedTabs';

export interface RiderBagItem {
  itemId: string;
  itemName: string;
  unit: string;
  remainingQty: number;
}

interface RouteScreenProps {
  riderId: string;
  riderName: string;
  currencySymbol: string;
  outlets: CachedOutlet[];
  deliveredOutletIds: Set<string>;
  localBills: Map<string, PrintableBill>;
  bagStock: RiderBagItem[];
  pendingSyncCount: number;
  onSyncNow: () => void;
  onSelectOutlet: (outlet: CachedOutlet) => void;
  onSignOut: () => void;
}

export function RouteScreen({
  riderId,
  riderName,
  currencySymbol,
  outlets,
  deliveredOutletIds,
  localBills,
  bagStock,
  pendingSyncCount,
  onSyncNow,
  onSelectOutlet,
  onSignOut,
}: RouteScreenProps) {
  const [showAllOutlets, setShowAllOutlets] = useState(false);

  const visibleOutlets = showAllOutlets
    ? outlets
    : outlets.filter((o) => o.assignedRiderId === riderId);

  return (
    <View style={styles.container}>
      <ScreenHeader
        title={riderName}
        subtitle={pendingSyncCount > 0 ? `${pendingSyncCount} offline bills waiting` : 'All synced'}
        rightActions={
          <>
            <TouchableOpacity style={styles.syncBtn} onPress={onSyncNow}>
              <Text style={styles.syncBtnText}>Sync</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.outBtn} onPress={onSignOut}>
              <Text style={styles.outBtnText}>Exit</Text>
            </TouchableOpacity>
          </>
        }
      />

      {bagStock.length > 0 && (
        <View style={styles.bagCard}>
          <Text style={styles.bagTitle}>Remaining Stock in Bag</Text>
          <View style={styles.bagRow}>
            {bagStock.map((s) => (
              <Text key={s.itemId} style={styles.bagPill}>
                {s.itemName}: {s.remainingQty} {s.unit}
              </Text>
            ))}
          </View>
        </View>
      )}

      <SegmentedTabs
        options={[
          { key: 'MY', label: 'My Route' },
          { key: 'ALL', label: 'All Outlets' },
        ]}
        activeKey={showAllOutlets ? 'ALL' : 'MY'}
        onChange={(key) => setShowAllOutlets(key === 'ALL')}
      />

      <FlatList
        data={visibleOutlets}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => {
          const done = deliveredOutletIds.has(item.id);
          const savedBill = localBills.get(item.id);
          return (
            <TouchableOpacity style={styles.card} onPress={() => onSelectOutlet(item)}>
              <View style={styles.cardRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.outletName}>{item.name}</Text>
                  <Text style={styles.outletMeta}>
                    Balance: {formatMoney(item.creditBalanceCents, currencySymbol)}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  {savedBill && (
                    <TouchableOpacity
                      style={styles.sharePill}
                      onPress={() => shareOutletBillPdf(savedBill)}
                    >
                      <Text style={styles.sharePillText}>Share Bill</Text>
                    </TouchableOpacity>
                  )}
                  <View style={[styles.badge, done ? styles.badgeDone : styles.badgePending]}>
                    <Text style={done ? styles.badgeDoneText : styles.badgePendingText}>
                      {done ? 'Delivered' : 'Pending'}
                    </Text>
                  </View>
                </View>
              </View>
            </TouchableOpacity>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc', paddingTop: 48, paddingHorizontal: 16 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  title: { fontSize: 20, fontWeight: '700', color: '#0f172a' },
  subtitle: { fontSize: 13, color: '#64748b' },
  headerActions: { flexDirection: 'row', gap: 8 },
  syncBtn: { backgroundColor: '#ea580c', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  syncBtnText: { color: '#fff', fontWeight: '700' },
  outBtn: { backgroundColor: '#e2e8f0', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 },
  outBtnText: { color: '#0f172a', fontWeight: '600' },
  bagCard: { backgroundColor: '#fff7ed', borderRadius: 10, padding: 12, marginBottom: 12, borderWidth: 1, borderColor: '#fed7aa' },
  bagTitle: { fontSize: 13, fontWeight: '700', color: '#9a3412', marginBottom: 6 },
  bagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  bagPill: { backgroundColor: '#fff', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, fontSize: 12, color: '#0f172a' },
  filterRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  tab: { flex: 1, paddingVertical: 10, borderRadius: 8, backgroundColor: '#e2e8f0', alignItems: 'center' },
  tabActive: { backgroundColor: '#0f172a' },
  tabText: { color: '#334155', fontWeight: '600' },
  tabTextActive: { color: '#fff', fontWeight: '700' },
  card: { backgroundColor: '#fff', borderRadius: 10, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: '#e2e8f0' },
  cardRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  outletName: { fontSize: 16, fontWeight: '700', color: '#0f172a' },
  outletMeta: { fontSize: 13, color: '#64748b', marginTop: 2 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeDone: { backgroundColor: '#dcfce7' },
  badgePending: { backgroundColor: '#fef3c7' },
  badgeDoneText: { color: '#166534', fontSize: 12, fontWeight: '700' },
  badgePendingText: { color: '#92400e', fontSize: 12, fontWeight: '700' },
  sharePill: { backgroundColor: '#e0f2fe', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  sharePillText: { color: '#0369a1', fontSize: 12, fontWeight: '700' },
});
