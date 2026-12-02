'use client';

import { useEffect, useState } from 'react';
import { formatMoney } from '@businessfriend/shared';
import { apiFetch, clearSession, getToken, setSession } from '@/lib/api';
import { PageHeader } from '@/components/PageHeader';
import { StatCard } from '@/components/StatCard';

interface DeliveryRow {
  id: string;
  billNumber: string;
  netTotalCents: number;
  paidCashCents: number;
  paidTransferCents: number;
  creditDeltaCents: number;
  outlet: { name: string };
  rider: { name: string };
}

export default function OverviewPage() {
  const [token, setTokenState] = useState<string | null>(null);
  const [phone, setPhone] = useState('0770000000');
  const [pin, setPin] = useState('1234');
  const [error, setError] = useState('');
  const [deliveries, setDeliveries] = useState<DeliveryRow[]>([]);

  useEffect(() => {
    const existing = getToken();
    setTokenState(existing);
    if (existing) {
      loadToday();
    }
  }, []);

  async function loadToday() {
    try {
      const today = new Date().toISOString().slice(0, 10);
      const data = await apiFetch<{ deliveries: DeliveryRow[] }>(`/api/deliveries?date=${today}`);
      setDeliveries(data.deliveries);
    } catch {
      setError('Session expired or API unreachable.');
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      const res = await apiFetch<{ token: string; user: Record<string, unknown> }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ phone, pin }),
      });
      setSession(res.token, res.user);
      setTokenState(res.token);
      loadToday();
    } catch {
      setError('Invalid phone or PIN.');
    }
  }

  if (!token) {
    return (
      <div className="card" style={{ maxWidth: 420, margin: '48px auto' }}>
        <h2 style={{ marginTop: 0 }}>Producer Sign In</h2>
        <p style={{ color: '#64748b', fontSize: 14 }}>
          Use your admin phone and PIN (default seed: 0770000000 / 1234).
        </p>
        <form onSubmit={handleLogin} className="grid">
          <div>
            <label style={{ fontSize: 13, fontWeight: 600 }}>Phone</label>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} required />
          </div>
          <div>
            <label style={{ fontSize: 13, fontWeight: 600 }}>PIN</label>
            <input type="password" value={pin} onChange={(e) => setPin(e.target.value)} required />
          </div>
          {error && <p style={{ color: '#dc2626', fontSize: 13, margin: 0 }}>{error}</p>}
          <button className="btn" type="submit">
            Sign In
          </button>
        </form>
      </div>
    );
  }

  const totalSales = deliveries.reduce((s, d) => s + d.netTotalCents, 0);
  const totalCash = deliveries.reduce((s, d) => s + d.paidCashCents, 0);
  const totalTransfer = deliveries.reduce((s, d) => s + d.paidTransferCents, 0);
  const totalCredit = deliveries.reduce((s, d) => s + Math.max(0, d.creditDeltaCents), 0);

  return (
    <div>
      <PageHeader
        title="Today's Operations"
        right={
          <button
            className="btn btn-secondary"
            onClick={() => {
              clearSession();
              setTokenState(null);
            }}
          >
            Sign Out
          </button>
        }
      />

      <div className="grid grid-4" style={{ marginBottom: 16 }}>
        <StatCard label="Total Net Sales" value={formatMoney(totalSales, 'Rs.')} />
        <StatCard label="Cash Collected" value={formatMoney(totalCash, 'Rs.')} color="#16a34a" />
        <StatCard label="Bank / QR Transfers" value={formatMoney(totalTransfer, 'Rs.')} />
        <StatCard label="Credit Extended" value={formatMoney(totalCredit, 'Rs.')} color="#d97706" />
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0, fontSize: 18 }}>Today&apos;s Outlet Deliveries</h2>
        {deliveries.length === 0 ? (
          <p style={{ color: '#64748b', fontSize: 14 }}>No deliveries logged yet today.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Bill #</th>
                <th>Outlet</th>
                <th>Rider</th>
                <th>Net Total</th>
                <th>Cash</th>
                <th>Transfer</th>
                <th>Credit Delta</th>
              </tr>
            </thead>
            <tbody>
              {deliveries.map((d) => (
                <tr key={d.id}>
                  <td>{d.billNumber}</td>
                  <td>{d.outlet.name}</td>
                  <td>{d.rider.name}</td>
                  <td>{formatMoney(d.netTotalCents, 'Rs.')}</td>
                  <td>{formatMoney(d.paidCashCents, 'Rs.')}</td>
                  <td>{formatMoney(d.paidTransferCents, 'Rs.')}</td>
                  <td>{formatMoney(d.creditDeltaCents, 'Rs.')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
