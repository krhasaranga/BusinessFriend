'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch, setSession } from '@/lib/api';
import { Badge } from '@/components/Badge';
import { PageHeader } from '@/components/PageHeader';
import { StatusBanner } from '@/components/StatusBanner';

interface BusinessRow {
  id: string;
  name: string;
  currencySymbol: string;
  isActive: boolean;
  _count: {
    users: number;
    items: number;
    outlets: number;
    deliveries: number;
  };
}

export default function BusinessesPage() {
  const router = useRouter();
  const [businesses, setBusinesses] = useState<BusinessRow[]>([]);
  const [status, setStatus] = useState('');

  const [name, setName] = useState('');
  const [currencySymbol, setCurrencySymbol] = useState('Rs.');
  const [adminName, setAdminName] = useState('');
  const [adminPhone, setAdminPhone] = useState('');
  const [adminPin, setAdminPin] = useState('');

  useEffect(() => {
    loadBusinesses();
  }, []);

  async function loadBusinesses() {
    try {
      const res = await apiFetch<{ businesses: BusinessRow[] }>('/api/platform/businesses');
      setBusinesses(res.businesses);
    } catch {
      setStatus('Super Admin access required. Sign in with a SUPER_ADMIN account on Overview.');
    }
  }

  async function createBusiness(e: React.FormEvent) {
    e.preventDefault();
    setStatus('');
    try {
      await apiFetch('/api/platform/businesses', {
        method: 'POST',
        body: JSON.stringify({
          name,
          currencySymbol,
          adminName,
          adminPhone,
          adminPin,
        }),
      });
      setName('');
      setAdminName('');
      setAdminPhone('');
      setAdminPin('');
      setStatus('Business account and initial Admin created.');
      loadBusinesses();
    } catch {
      setStatus('Could not create business account.');
    }
  }

  async function toggleActive(b: BusinessRow) {
    await apiFetch(`/api/platform/businesses/${b.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !b.isActive }),
    });
    setStatus(`${b.name} is now ${!b.isActive ? 'Active' : 'Suspended'}.`);
    loadBusinesses();
  }

  async function switchToBusiness(b: BusinessRow) {
    const res = await apiFetch<{ token: string; business: BusinessRow }>(
      `/api/platform/businesses/${b.id}/switch`,
      { method: 'POST', body: JSON.stringify({}) },
    );
    const rawUser = localStorage.getItem('bf_user');
    const prevUser = rawUser ? (JSON.parse(rawUser) as Record<string, unknown>) : {};
    setSession(res.token, {
      ...prevUser,
      producerId: b.id,
      producerName: b.name,
      currencySymbol: b.currencySymbol,
    });
    router.push('/');
  }

  return (
    <div>
      <PageHeader title="Business Accounts (Super Admin)" />
      <StatusBanner message={status} />

      <div className="card">
        <table>
          <thead>
            <tr>
              <th>Business Name</th>
              <th>Currency</th>
              <th>Staff</th>
              <th>Items</th>
              <th>Outlets</th>
              <th>Deliveries</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {businesses.map((b) => (
              <tr key={b.id}>
                <td>
                  <strong>{b.name}</strong>
                </td>
                <td>{b.currencySymbol}</td>
                <td>{b._count.users}</td>
                <td>{b._count.items}</td>
                <td>{b._count.outlets}</td>
                <td>{b._count.deliveries}</td>
                <td>
                  <Badge label={b.isActive ? 'ACTIVE' : 'SUSPENDED'} tone={b.isActive ? 'green' : 'red'} />
                </td>
                <td style={{ display: 'flex', gap: 8 }}>
                  <button className="btn" onClick={() => switchToBusiness(b)}>
                    Manage
                  </button>
                  <button className="btn btn-secondary" onClick={() => toggleActive(b)}>
                    {b.isActive ? 'Suspend' : 'Activate'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0, fontSize: 18 }}>Create New Business Account</h2>
        <form onSubmit={createBusiness} className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
          <input
            placeholder="Business name (e.g., Lanka Bakes)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <input
            placeholder="Currency (e.g., Rs., $)"
            value={currencySymbol}
            onChange={(e) => setCurrencySymbol(e.target.value)}
            required
          />
          <input
            placeholder="Owner / Admin Name"
            value={adminName}
            onChange={(e) => setAdminName(e.target.value)}
            required
          />
          <input
            placeholder="Owner Phone"
            value={adminPhone}
            onChange={(e) => setAdminPhone(e.target.value)}
            required
          />
          <input
            type="password"
            placeholder="Owner PIN (4+ digits)"
            value={adminPin}
            onChange={(e) => setAdminPin(e.target.value)}
            required
            minLength={4}
          />
          <button className="btn" type="submit">
            Create Business
          </button>
        </form>
      </div>
    </div>
  );
}
