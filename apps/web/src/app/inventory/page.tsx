'use client';

import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { PageHeader } from '@/components/PageHeader';
import { StatusBanner } from '@/components/StatusBanner';

interface Item {
  id: string;
  name: string;
  unit: string;
  defaultPriceCents: number;
  allowReturns: boolean;
}

interface Rider {
  id: string;
  name: string;
}

export default function InventoryPage() {
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [items, setItems] = useState<Item[]>([]);
  const [riders, setRiders] = useState<Rider[]>([]);
  const [batchQty, setBatchQty] = useState<Record<string, number>>({});
  const [dispatchQty, setDispatchQty] = useState<Record<string, number>>({});
  const [status, setStatus] = useState('');

  const [newName, setNewName] = useState('');
  const [newUnit, setNewUnit] = useState('slice');
  const [newPrice, setNewPrice] = useState('250');

  useEffect(() => {
    loadData();
  }, [date]);

  async function loadData() {
    try {
      const [itemsRes, ridersRes, batchRes, dispRes] = await Promise.all([
        apiFetch<{ items: Item[] }>('/api/items'),
        apiFetch<{ riders: Rider[] }>('/api/riders'),
        apiFetch<{ batches: { itemId: string; preparedQty: number }[] }>(`/api/batches?date=${date}`),
        apiFetch<{ dispatches: { riderId: string; itemId: string; dispatchedQty: number }[] }>(
          `/api/dispatches?date=${date}`,
        ),
      ]);
      setItems(itemsRes.items);
      setRiders(ridersRes.riders);

      const bMap: Record<string, number> = {};
      for (const b of batchRes.batches) bMap[b.itemId] = b.preparedQty;
      setBatchQty(bMap);

      const dMap: Record<string, number> = {};
      for (const d of dispRes.dispatches) dMap[`${d.riderId}:${d.itemId}`] = d.dispatchedQty;
      setDispatchQty(dMap);
    } catch {
      setStatus('Please sign in on Overview first.');
    }
  }

  async function saveBatches() {
    const payload = items.map((item) => ({
      date,
      itemId: item.id,
      preparedQty: Number(batchQty[item.id] ?? 0),
    }));
    await apiFetch('/api/batches', { method: 'POST', body: JSON.stringify(payload) });
    setStatus('Daily prepared batch saved.');
  }

  async function saveDispatches() {
    const payload: { date: string; riderId: string; itemId: string; dispatchedQty: number }[] = [];
    for (const rider of riders) {
      for (const item of items) {
        payload.push({
          date,
          riderId: rider.id,
          itemId: item.id,
          dispatchedQty: Number(dispatchQty[`${rider.id}:${item.id}`] ?? 0),
        });
      }
    }
    await apiFetch('/api/dispatches', { method: 'POST', body: JSON.stringify(payload) });
    setStatus('Morning rider dispatches saved.');
  }

  async function toggleAllowReturns(item: Item) {
    await apiFetch(`/api/items/${item.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ allowReturns: !item.allowReturns }),
    });
    setStatus(`Updated return policy for ${item.name}.`);
    loadData();
  }

  async function updateItemPrice(item: Item, rawPrice: string) {
    const parsed = Number(rawPrice);
    if (Number.isNaN(parsed) || parsed < 0) return;
    await apiFetch(`/api/items/${item.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ defaultPriceCents: Math.round(parsed * 100) }),
    });
    setStatus(`Updated default price for ${item.name}.`);
    loadData();
  }

  async function archiveItem(item: Item) {
    await apiFetch(`/api/items/${item.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: false }),
    });
    setStatus(`Archived ${item.name}.`);
    loadData();
  }

  async function createItem(e: React.FormEvent) {
    e.preventDefault();
    await apiFetch('/api/items', {
      method: 'POST',
      body: JSON.stringify({
        name: newName,
        unit: newUnit,
        defaultPriceCents: Math.round(Number(newPrice) * 100),
        allowReturns: true,
      }),
    });
    setNewName('');
    loadData();
  }

  return (
    <div>
      <PageHeader
        title="Daily Inventory & Rider Dispatch"
        right={
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ width: 170 }} />
        }
      />

      <StatusBanner message={status} />

      <div className="card">
        <h2 style={{ marginTop: 0, fontSize: 18 }}>1. Morning Prepared Batch &amp; Rider Assignment</h2>
        <table>
          <thead>
            <tr>
              <th>Item</th>
              <th>Default Price</th>
              <th>Returns</th>
              <th>Prepared Today</th>
              {riders.map((r) => (
                <th key={r.id}>{r.name}</th>
              ))}
              <th></th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id}>
                <td>
                  <strong>{item.name}</strong> <span style={{ color: '#64748b' }}>({item.unit})</span>
                </td>
                <td style={{ width: 120 }}>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    defaultValue={(item.defaultPriceCents / 100).toFixed(2)}
                    onBlur={(e) => {
                      const nextCents = Math.round(Number(e.target.value) * 100);
                      if (nextCents !== item.defaultPriceCents) {
                        updateItemPrice(item, e.target.value);
                      }
                    }}
                  />
                </td>
                <td style={{ width: 110 }}>
                  <button
                    className="btn btn-secondary"
                    style={{ padding: '4px 10px', fontSize: 12 }}
                    onClick={() => toggleAllowReturns(item)}
                  >
                    {item.allowReturns ? 'Allowed' : 'No Returns'}
                  </button>
                </td>
                <td style={{ width: 120 }}>
                  <input
                    type="number"
                    min={0}
                    value={batchQty[item.id] ?? 0}
                    onChange={(e) => setBatchQty({ ...batchQty, [item.id]: Number(e.target.value) })}
                  />
                </td>
                {riders.map((r) => {
                  const key = `${r.id}:${item.id}`;
                  return (
                    <td key={r.id} style={{ width: 120 }}>
                      <input
                        type="number"
                        min={0}
                        value={dispatchQty[key] ?? 0}
                        onChange={(e) => setDispatchQty({ ...dispatchQty, [key]: Number(e.target.value) })}
                      />
                    </td>
                  );
                })}
                <td style={{ width: 80 }}>
                  <button
                    className="btn btn-secondary"
                    style={{ padding: '4px 10px', fontSize: 12 }}
                    onClick={() => archiveItem(item)}
                  >
                    Archive
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div style={{ display: 'flex', gap: 12, marginTop: 16 }}>
          <button className="btn" onClick={saveBatches}>
            Save Prepared Batch
          </button>
          <button className="btn" onClick={saveDispatches}>
            Assign Stock to Riders
          </button>
        </div>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0, fontSize: 18 }}>Add Food Item</h2>
        <form onSubmit={createItem} style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <input
            placeholder="Item name (e.g., Mango Jam 250g)"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            required
            style={{ flex: 2, minWidth: 200 }}
          />
          <input
            placeholder="Unit (slice, jar, pack)"
            value={newUnit}
            onChange={(e) => setNewUnit(e.target.value)}
            required
            style={{ flex: 1, minWidth: 120 }}
          />
          <input
            type="number"
            step="0.01"
            placeholder="Price (Rs.)"
            value={newPrice}
            onChange={(e) => setNewPrice(e.target.value)}
            required
            style={{ flex: 1, minWidth: 120 }}
          />
          <button className="btn" type="submit">
            Add Item
          </button>
        </form>
      </div>
    </div>
  );
}
