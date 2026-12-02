'use client';

import { useEffect, useState } from 'react';
import { formatMoney } from '@businessfriend/shared';
import { apiFetch } from '@/lib/api';
import { PageHeader } from '@/components/PageHeader';
import { StatusBanner } from '@/components/StatusBanner';

interface Item {
  id: string;
  name: string;
  unit: string;
  defaultPriceCents: number;
}

interface Rider {
  id: string;
  name: string;
}

interface Outlet {
  id: string;
  name: string;
  phone: string | null;
  address: string | null;
  routeOrder: number;
  creditBalanceCents: number;
  assignedRider: { id: string; name: string } | null;
  customPrices: { itemId: string; customPriceCents: number }[];
}

interface OutletDelivery {
  id: string;
  billNumber: string;
  deliveryDate: string;
  netTotalCents: number;
  paidCashCents: number;
  paidTransferCents: number;
  newBalanceCents: number;
}

interface BillDetail {
  id: string;
  billNumber: string;
  deliveryDate: string;
  previousBalanceCents: number;
  netTotalCents: number;
  paidCashCents: number;
  paidTransferCents: number;
  newBalanceCents: number;
  rider: { name: string };
  lines: {
    id: string;
    deliveredQty: number;
    returnedQty: number;
    unitPriceCents: number;
    lineTotalCents: number;
    item: { name: string; unit: string };
  }[];
}

export default function OutletsPage() {
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [riders, setRiders] = useState<Rider[]>([]);
  const [selectedOutlet, setSelectedOutlet] = useState<Outlet | null>(null);
  const [outletDeliveries, setOutletDeliveries] = useState<OutletDelivery[]>([]);
  const [selectedBill, setSelectedBill] = useState<BillDetail | null>(null);

  // New outlet form
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [assignedRiderId, setAssignedRiderId] = useState('');

  // Custom pricing & payment inputs
  const [priceInputs, setPriceInputs] = useState<Record<string, string>>({});
  const [payMethod, setPayMethod] = useState<'CASH' | 'TRANSFER'>('TRANSFER');
  const [payAmount, setPayAmount] = useState('');
  const [payNote, setPayNote] = useState('');
  const [status, setStatus] = useState('');

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    try {
      const [outletsRes, itemsRes, ridersRes] = await Promise.all([
        apiFetch<{ outlets: Outlet[] }>('/api/outlets'),
        apiFetch<{ items: Item[] }>('/api/items'),
        apiFetch<{ riders: Rider[] }>('/api/riders'),
      ]);
      setOutlets(outletsRes.outlets);
      setItems(itemsRes.items);
      setRiders(ridersRes.riders);
    } catch {
      setStatus('Please sign in on Overview first.');
    }
  }

  async function openOutletDetails(outlet: Outlet) {
    setSelectedOutlet(outlet);
    setSelectedBill(null);
    const map: Record<string, string> = {};
    for (const item of items) {
      const custom = outlet.customPrices.find((p) => p.itemId === item.id);
      map[item.id] = custom ? (custom.customPriceCents / 100).toFixed(2) : '';
    }
    setPriceInputs(map);

    const res = await apiFetch<{ deliveries: OutletDelivery[] }>(`/api/deliveries?outletId=${outlet.id}`);
    setOutletDeliveries(res.deliveries);
  }

  async function viewBill(deliveryId: string) {
    const res = await apiFetch<{ bill: BillDetail }>(`/api/deliveries/${deliveryId}/bill`);
    setSelectedBill(res.bill);
  }

  async function addOutlet(e: React.FormEvent) {
    e.preventDefault();
    await apiFetch('/api/outlets', {
      method: 'POST',
      body: JSON.stringify({
        name,
        phone: phone || undefined,
        address: address || undefined,
        assignedRiderId: assignedRiderId || null,
        routeOrder: outlets.length + 1,
      }),
    });
    setName('');
    setPhone('');
    setAddress('');
    setAssignedRiderId('');
    setStatus('Outlet added.');
    loadData();
  }

  async function reassignRider(outletId: string, riderId: string) {
    await apiFetch(`/api/outlets/${outletId}`, {
      method: 'PATCH',
      body: JSON.stringify({ assignedRiderId: riderId || null }),
    });
    setStatus('Rider assignment updated.');
    loadData();
  }

  async function saveCustomPrice(outletId: string, itemId: string) {
    const raw = priceInputs[itemId];
    if (!raw) return;
    await apiFetch('/api/outlets/prices', {
      method: 'PUT',
      body: JSON.stringify({
        outletId,
        itemId,
        customPriceCents: Math.round(Number(raw) * 100),
      }),
    });
    setStatus('Custom price saved.');
    await loadData();
  }

  async function recordPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedOutlet || !payAmount) return;
    await apiFetch('/api/payments', {
      method: 'POST',
      body: JSON.stringify({
        outletId: selectedOutlet.id,
        method: payMethod,
        amountCents: Math.round(Number(payAmount) * 100),
        referenceNote: payNote || undefined,
      }),
    });
    setPayAmount('');
    setPayNote('');
    setStatus('Payment recorded and credit balance updated.');
    await loadData();
    setSelectedOutlet((prev) =>
      prev
        ? { ...prev, creditBalanceCents: prev.creditBalanceCents - Math.round(Number(payAmount) * 100) }
        : null,
    );
  }

  return (
    <div>
      <PageHeader title="Retail Outlets, Custom Pricing & Ledgers" />
      <StatusBanner message={status} />

      <div className="card">
        <table>
          <thead>
            <tr>
              <th>Route #</th>
              <th>Outlet Name</th>
              <th>Assigned Rider</th>
              <th>Phone</th>
              <th>Custom Prices</th>
              <th>Credit Balance</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {outlets.map((o) => (
              <tr key={o.id}>
                <td>{o.routeOrder}</td>
                <td>
                  <strong>{o.name}</strong>
                  {o.address && <div style={{ fontSize: 12, color: '#64748b' }}>{o.address}</div>}
                </td>
                <td style={{ width: 180 }}>
                  <select
                    value={o.assignedRider?.id ?? ''}
                    onChange={(e) => reassignRider(o.id, e.target.value)}
                  >
                    <option value="">Unassigned</option>
                    {riders.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </td>
                <td>{o.phone ?? '-'}</td>
                <td>{o.customPrices.length}</td>
                <td style={{ fontWeight: 700, color: o.creditBalanceCents > 0 ? '#d97706' : '#16a34a' }}>
                  {formatMoney(o.creditBalanceCents, 'Rs.')}
                </td>
                <td>
                  <button className="btn btn-secondary" onClick={() => openOutletDetails(o)}>
                    Prices &amp; Bills
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selectedOutlet && (
        <div className="card" style={{ borderColor: '#ea580c' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h2 style={{ margin: 0, fontSize: 18 }}>
              {selectedOutlet.name} — Balance: {formatMoney(selectedOutlet.creditBalanceCents, 'Rs.')}
            </h2>
            <button className="btn btn-secondary" onClick={() => setSelectedOutlet(null)}>
              Close
            </button>
          </div>

          <h3 style={{ fontSize: 15, marginBottom: 8 }}>Custom Wholesale Prices</h3>
          <table style={{ marginBottom: 16 }}>
            <thead>
              <tr>
                <th>Item</th>
                <th>Standard Price</th>
                <th>Custom Price (Rs.)</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td>{item.name}</td>
                  <td>{formatMoney(item.defaultPriceCents, 'Rs.')}</td>
                  <td style={{ width: 150 }}>
                    <input
                      type="number"
                      step="0.01"
                      placeholder="Default"
                      value={priceInputs[item.id] ?? ''}
                      onChange={(e) => setPriceInputs({ ...priceInputs, [item.id]: e.target.value })}
                    />
                  </td>
                  <td style={{ width: 100 }}>
                    <button
                      className="btn"
                      onClick={() => saveCustomPrice(selectedOutlet.id, item.id)}
                    >
                      Save
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <h3 style={{ fontSize: 15, marginBottom: 8 }}>Record Credit Payment</h3>
          <form onSubmit={recordPayment} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
            <select
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value as 'CASH' | 'TRANSFER')}
              style={{ width: 140 }}
            >
              <option value="TRANSFER">Bank / QR</option>
              <option value="CASH">Cash</option>
            </select>
            <input
              type="number"
              step="0.01"
              placeholder="Amount (Rs.)"
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              required
              style={{ width: 150 }}
            />
            <input
              placeholder="Reference note (optional)"
              value={payNote}
              onChange={(e) => setPayNote(e.target.value)}
              style={{ flex: 1, minWidth: 180 }}
            />
            <button className="btn" type="submit">
              Record Payment
            </button>
          </form>

          <h3 style={{ fontSize: 15, marginBottom: 8 }}>Recent Bills</h3>
          {outletDeliveries.length === 0 ? (
            <p style={{ color: '#64748b', fontSize: 13 }}>No bills recorded for this outlet yet.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Bill #</th>
                  <th>Date</th>
                  <th>Net Bill</th>
                  <th>Cash</th>
                  <th>Transfer</th>
                  <th>Balance After</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {outletDeliveries.map((d) => (
                  <tr key={d.id}>
                    <td>{d.billNumber}</td>
                    <td>{d.deliveryDate}</td>
                    <td>{formatMoney(d.netTotalCents, 'Rs.')}</td>
                    <td>{formatMoney(d.paidCashCents, 'Rs.')}</td>
                    <td>{formatMoney(d.paidTransferCents, 'Rs.')}</td>
                    <td>{formatMoney(d.newBalanceCents, 'Rs.')}</td>
                    <td>
                      <button
                        className="btn btn-secondary"
                        style={{ padding: '4px 10px', fontSize: 12 }}
                        onClick={() => viewBill(d.id)}
                      >
                        View Bill
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {selectedBill && (
            <div style={{ marginTop: 16, padding: 16, background: '#f8fafc', borderRadius: 8, border: '1px solid #cbd5e1' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <strong>
                  Bill {selectedBill.billNumber} ({selectedBill.deliveryDate}) — Rider: {selectedBill.rider.name}
                </strong>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="btn btn-secondary" onClick={() => window.print()}>
                    Print
                  </button>
                  <button className="btn btn-secondary" onClick={() => setSelectedBill(null)}>
                    Close
                  </button>
                </div>
              </div>
              <table>
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Delivered</th>
                    <th>Returned</th>
                    <th>Unit Price</th>
                    <th>Line Total</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedBill.lines.map((line) => (
                    <tr key={line.id}>
                      <td>{line.item.name}</td>
                      <td>{line.deliveredQty} {line.item.unit}</td>
                      <td>{line.returnedQty}</td>
                      <td>{formatMoney(line.unitPriceCents, 'Rs.')}</td>
                      <td>{formatMoney(line.lineTotalCents, 'Rs.')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div style={{ textAlign: 'right', marginTop: 10, fontSize: 14 }}>
                Previous Balance: {formatMoney(selectedBill.previousBalanceCents, 'Rs.')} | Net Bill:{' '}
                <strong>{formatMoney(selectedBill.netTotalCents, 'Rs.')}</strong> | New Balance:{' '}
                <strong>{formatMoney(selectedBill.newBalanceCents, 'Rs.')}</strong>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="card">
        <h2 style={{ marginTop: 0, fontSize: 18 }}>Add Retail Outlet</h2>
        <form onSubmit={addOutlet} style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <input
            placeholder="Outlet name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            style={{ flex: 2, minWidth: 180 }}
          />
          <input
            placeholder="WhatsApp / Phone"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            style={{ flex: 1, minWidth: 140 }}
          />
          <input
            placeholder="Address"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            style={{ flex: 2, minWidth: 180 }}
          />
          <select
            value={assignedRiderId}
            onChange={(e) => setAssignedRiderId(e.target.value)}
            style={{ flex: 1, minWidth: 150 }}
          >
            <option value="">Assign Rider (Optional)</option>
            {riders.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
          <button className="btn" type="submit">
            Add Outlet
          </button>
        </form>
      </div>
    </div>
  );
}
