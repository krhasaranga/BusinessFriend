import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import {
  calculateBillSummary,
  formatMoney,
  resolveUnitPrice,
  type RecordPaymentInput,
  type SyncDeliveryInput,
} from '@businessfriend/shared';
import type { CachedItem, CachedOutlet } from '../db/sqlite';
import { shareOutletBillPdf, type PrintableBill } from '../utils/billShare';
import { QuantityStepper } from '../components/QuantityStepper';

interface DeliveryScreenProps {
  outlet: CachedOutlet;
  items: CachedItem[];
  producerName: string;
  riderName: string;
  currencySymbol: string;
  onBack: () => void;
  onSaveDelivery: (payload: SyncDeliveryInput, bill: PrintableBill) => Promise<void>;
  onCollectPayment: (payments: RecordPaymentInput[]) => Promise<void>;
}

export function DeliveryScreen({
  outlet,
  items,
  producerName,
  riderName,
  currencySymbol,
  onBack,
  onSaveDelivery,
  onCollectPayment,
}: DeliveryScreenProps) {
  const [delivered, setDelivered] = useState<Record<string, number>>({});
  const [returned, setReturned] = useState<Record<string, number>>({});
  const [cashInput, setCashInput] = useState('0');
  const [transferInput, setTransferInput] = useState('0');
  const [saving, setSaving] = useState(false);

  const customPrices = useMemo(() => {
    const parsed = JSON.parse(outlet.customPricesJson) as { itemId: string; customPriceCents: number }[];
    return new Map(parsed.map((p) => [p.itemId, p.customPriceCents]));
  }, [outlet.customPricesJson]);

  const activeLines = items
    .map((item) => {
      const delQty = delivered[item.id] ?? 0;
      const retQty = item.allowReturns ? returned[item.id] ?? 0 : 0;
      const unitPriceCents = resolveUnitPrice(item.defaultPriceCents, customPrices.get(item.id));
      return { item, delQty, retQty, unitPriceCents };
    })
    .filter((l) => l.delQty > 0 || l.retQty > 0);

  const paidCashCents = Math.round(Number(cashInput || 0) * 100);
  const paidTransferCents = Math.round(Number(transferInput || 0) * 100);

  const summary = calculateBillSummary({
    lines: activeLines.map((l) => ({
      deliveredQty: l.delQty,
      returnedQty: l.retQty,
      unitPriceCents: l.unitPriceCents,
    })),
    previousBalanceCents: outlet.creditBalanceCents,
    paidCashCents,
    paidTransferCents,
  });

  async function handleSave(shareBill: boolean) {
    if (activeLines.length === 0) {
      if (paidCashCents <= 0 && paidTransferCents <= 0) return;
      setSaving(true);
      try {
        const payments: RecordPaymentInput[] = [];
        if (paidCashCents > 0) {
          payments.push({ outletId: outlet.id, method: 'CASH', amountCents: paidCashCents });
        }
        if (paidTransferCents > 0) {
          payments.push({ outletId: outlet.id, method: 'TRANSFER', amountCents: paidTransferCents });
        }
        await onCollectPayment(payments);
        onBack();
      } finally {
        setSaving(false);
      }
      return;
    }

    setSaving(true);
    try {
      const clientMutationId = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      const deliveredAt = new Date().toISOString();

      const payload: SyncDeliveryInput = {
        clientMutationId,
        outletId: outlet.id,
        deliveredAt,
        items: activeLines.map((l) => ({
          itemId: l.item.id,
          deliveredQty: l.delQty,
          returnedQty: l.retQty,
        })),
        paidCashCents,
        paidTransferCents,
      };

      const billNumber = `INV-${deliveredAt.slice(0, 10).replace(/-/g, '')}-${clientMutationId.slice(0, 6).toUpperCase()}`;
      const bill: PrintableBill = {
        producerName,
        currencySymbol,
        billNumber,
        deliveredAt,
        outletName: outlet.name,
        riderName,
        lines: activeLines.map((l, idx) => ({
          name: l.item.name,
          deliveredQty: l.delQty,
          returnedQty: l.retQty,
          unitPriceCents: l.unitPriceCents,
          lineTotalCents: summary.lineTotalsCents[idx],
        })),
        previousBalanceCents: outlet.creditBalanceCents,
        netTotalCents: summary.netTotalCents,
        paidCashCents,
        paidTransferCents,
        newBalanceCents: summary.newBalanceCents,
      };

      await onSaveDelivery(payload, bill);

      if (shareBill) {
        await shareOutletBillPdf(bill);
      }

      onBack();
    } finally {
      setSaving(false);
    }
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 40 }}>
      <TouchableOpacity onPress={onBack} style={styles.backBtn}>
        <Text style={styles.backText}>← Back to Route</Text>
      </TouchableOpacity>

      <Text style={styles.title}>{outlet.name}</Text>
      <Text style={styles.subtitle}>
        Previous Balance: {formatMoney(outlet.creditBalanceCents, currencySymbol)}
      </Text>

      {items.map((item) => {
        const unitPrice = resolveUnitPrice(item.defaultPriceCents, customPrices.get(item.id));
        const delQty = delivered[item.id] ?? 0;
        const retQty = returned[item.id] ?? 0;
        return (
          <View key={item.id} style={styles.itemCard}>
            <View style={{ flex: 1 }}>
              <Text style={styles.itemName}>{item.name}</Text>
              <Text style={styles.itemPrice}>
                {formatMoney(unitPrice, currencySymbol)} / {item.unit}
              </Text>
            </View>
            <QuantityStepper
              label="Del"
              value={delQty}
              onChange={(next) => setDelivered({ ...delivered, [item.id]: next })}
            />

            {item.allowReturns === 1 && (
              <QuantityStepper
                label="Ret"
                value={retQty}
                onChange={(next) => setReturned({ ...returned, [item.id]: next })}
              />
            )}
          </View>
        );
      })}

      <View style={styles.summaryCard}>
        <Text style={styles.summaryLine}>
          Today&apos;s Net Bill: {formatMoney(summary.netTotalCents, currencySymbol)}
        </Text>
        <View style={styles.quickPayRow}>
          <TouchableOpacity
            style={styles.quickBtn}
            onPress={() => {
              setCashInput((Math.max(0, summary.netTotalCents) / 100).toFixed(2));
              setTransferInput('0');
            }}
          >
            <Text style={styles.quickBtnText}>Full Cash</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.quickBtn}
            onPress={() => {
              setCashInput('0');
              setTransferInput((Math.max(0, summary.netTotalCents) / 100).toFixed(2));
            }}
          >
            <Text style={styles.quickBtnText}>Full Transfer</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.quickBtn}
            onPress={() => {
              setCashInput('0');
              setTransferInput('0');
            }}
          >
            <Text style={styles.quickBtnText}>On Credit</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.inputRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.inputLabel}>Cash Paid</Text>
            <TextInput style={styles.input} keyboardType="decimal-pad" value={cashInput} onChangeText={setCashInput} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.inputLabel}>Transfer Paid</Text>
            <TextInput
              style={styles.input}
              keyboardType="decimal-pad"
              value={transferInput}
              onChangeText={setTransferInput}
            />
          </View>
        </View>

        <Text style={styles.newBalance}>
          New Balance Due: {formatMoney(summary.newBalanceCents, currencySymbol)}
        </Text>
      </View>

      <View style={styles.actionRow}>
        <TouchableOpacity
          style={[styles.saveBtn, { backgroundColor: '#0f172a' }]}
          onPress={() => handleSave(false)}
          disabled={saving}
        >
          <Text style={styles.saveBtnText}>Save Only</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.saveBtn} onPress={() => handleSave(true)} disabled={saving}>
          <Text style={styles.saveBtnText}>Save &amp; Share Bill</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc', paddingTop: 48, paddingHorizontal: 16 },
  backBtn: { marginBottom: 8 },
  backText: { color: '#ea580c', fontWeight: '700', fontSize: 15 },
  title: { fontSize: 22, fontWeight: '800', color: '#0f172a' },
  subtitle: { fontSize: 14, color: '#64748b', marginBottom: 16 },
  itemCard: {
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
  itemPrice: { fontSize: 12, color: '#64748b' },
  stepperGroup: { alignItems: 'center' },
  stepperLabel: { fontSize: 11, color: '#64748b', marginBottom: 2 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stepBtn: { backgroundColor: '#e2e8f0', width: 32, height: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  stepBtnText: { fontSize: 18, fontWeight: '700' },
  stepInput: {
    minWidth: 34,
    textAlign: 'center',
    fontWeight: '700',
    fontSize: 15,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 6,
    paddingVertical: 4,
    paddingHorizontal: 4,
    backgroundColor: '#f8fafc',
  },
  summaryCard: { backgroundColor: '#fff', borderRadius: 12, padding: 16, marginTop: 12, borderWidth: 1, borderColor: '#e2e8f0' },
  summaryLine: { fontSize: 17, fontWeight: '800', color: '#0f172a', marginBottom: 10 },
  quickPayRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  quickBtn: { flex: 1, backgroundColor: '#f1f5f9', paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  quickBtnText: { fontSize: 12, fontWeight: '700', color: '#0f172a' },
  inputRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  inputLabel: { fontSize: 12, color: '#64748b', marginBottom: 4 },
  input: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 8, padding: 10, fontSize: 15, backgroundColor: '#fff' },
  newBalance: { fontSize: 16, fontWeight: '700', color: '#ea580c' },
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 16 },
  saveBtn: { flex: 1, backgroundColor: '#ea580c', padding: 16, borderRadius: 10, alignItems: 'center' },
  saveBtnText: { color: '#fff', fontSize: 15, fontWeight: '700' },
});
