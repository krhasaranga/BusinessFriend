'use client';

import { useEffect, useState } from 'react';
import { formatMoney } from '@businessfriend/shared';
import { apiFetch } from '@/lib/api';
import { Badge } from '@/components/Badge';
import { PageHeader } from '@/components/PageHeader';

interface RiderSummary {
  rider: { id: string; name: string; phone: string };
  date: string;
  deliveryCount: number;
  totalSalesCents: number;
  expectedCashCents: number;
  transferCollectedCents: number;
  creditGivenCents: number;
  actualCashCents: number | null;
  status: 'PENDING' | 'RECONCILED';
  items: {
    itemId: string;
    itemName: string;
    unit: string;
    dispatchedQty: number;
    deliveredQty: number;
    returnedSpoiledQty: number;
    leftoverFreshQty: number;
    varianceQty: number;
  }[];
}

export default function ReconciliationPage() {
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [summaries, setSummaries] = useState<RiderSummary[]>([]);
  const [cashInputs, setCashInputs] = useState<Record<string, string>>({});
  const [leftoverInputs, setLeftoverInputs] = useState<Record<string, number>>({});

  useEffect(() => {
    loadReconciliation();
  }, [date]);

  async function loadReconciliation() {
    try {
      const res = await apiFetch<{ summaries: RiderSummary[] }>(`/api/reconciliation/daily?date=${date}`);
      setSummaries(res.summaries);
      const cashMap: Record<string, string> = {};
      const leftMap: Record<string, number> = {};
      for (const s of res.summaries) {
        cashMap[s.rider.id] = ((s.actualCashCents ?? s.expectedCashCents) / 100).toFixed(2);
        for (const item of s.items) {
          leftMap[`${s.rider.id}:${item.itemId}`] = item.leftoverFreshQty;
        }
      }
      setCashInputs(cashMap);
      setLeftoverInputs(leftMap);
    } catch {
      // Handled when unauthenticated
    }
  }

  async function closeRiderDay(s: RiderSummary) {
    const actualCashCents = Math.round(Number(cashInputs[s.rider.id] ?? 0) * 100);
    await apiFetch('/api/reconciliation/close', {
      method: 'POST',
      body: JSON.stringify({
        riderId: s.rider.id,
        date,
        actualCashCents,
        leftoverFreshByItem: s.items.map((item) => ({
          itemId: item.itemId,
          leftoverFreshQty: Number(leftoverInputs[`${s.rider.id}:${item.itemId}`] ?? 0),
        })),
      }),
    });
    loadReconciliation();
  }

  return (
    <div>
      <PageHeader
        title="End-of-Day Rider Reconciliation"
        right={
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ width: 170 }} />
        }
      />

      {summaries.map((s) => (
        <div key={s.rider.id} className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <div>
              <strong style={{ fontSize: 18 }}>{s.rider.name}</strong>
              <span style={{ marginLeft: 12, fontSize: 13, color: '#64748b' }}>
                {s.deliveryCount} deliveries | Sales: {formatMoney(s.totalSalesCents, 'Rs.')}
              </span>
            </div>
            <Badge label={s.status} tone={s.status === 'RECONCILED' ? 'green' : 'amber'} />
          </div>

          <table>
            <thead>
              <tr>
                <th>Item</th>
                <th>Dispatched</th>
                <th>Delivered</th>
                <th>Spoiled Returns</th>
                <th>Leftover Fresh</th>
                <th>Variance</th>
              </tr>
            </thead>
            <tbody>
              {s.items.map((item) => (
                <tr key={item.itemId}>
                  <td>{item.itemName}</td>
                  <td>{item.dispatchedQty}</td>
                  <td>{item.deliveredQty}</td>
                  <td>{item.returnedSpoiledQty}</td>
                  <td style={{ width: 110 }}>
                    <input
                      type="number"
                      min={0}
                      value={leftoverInputs[`${s.rider.id}:${item.itemId}`] ?? 0}
                      onChange={(e) =>
                        setLeftoverInputs({
                          ...leftoverInputs,
                          [`${s.rider.id}:${item.itemId}`]: Number(e.target.value),
                        })
                      }
                    />
                  </td>
                  <td style={{ fontWeight: 700, color: item.varianceQty === 0 ? '#16a34a' : '#dc2626' }}>
                    {item.varianceQty}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginTop: 16,
              gap: 16,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ fontSize: 14 }}>
              Expected Cash: <strong>{formatMoney(s.expectedCashCents, 'Rs.')}</strong> | Transfers:{' '}
              <strong>{formatMoney(s.transferCollectedCents, 'Rs.')}</strong> | Credit:{' '}
              <strong>{formatMoney(s.creditGivenCents, 'Rs.')}</strong>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <label style={{ fontSize: 13, fontWeight: 600 }}>Actual Cash (Rs.)</label>
              <input
                type="number"
                step="0.01"
                value={cashInputs[s.rider.id] ?? '0'}
                onChange={(e) => setCashInputs({ ...cashInputs, [s.rider.id]: e.target.value })}
                style={{ width: 130 }}
              />
              <button className="btn" onClick={() => closeRiderDay(s)}>
                Close &amp; Reconcile
              </button>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
