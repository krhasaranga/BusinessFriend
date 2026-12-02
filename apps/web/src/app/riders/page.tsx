'use client';

import { useEffect, useState } from 'react';
import type { UserRole } from '@businessfriend/shared';
import { apiFetch } from '@/lib/api';
import { Badge, type BadgeTone } from '@/components/Badge';
import { PageHeader } from '@/components/PageHeader';
import { StatusBanner } from '@/components/StatusBanner';

const ROLE_TONES: Record<UserRole, BadgeTone> = {
  SUPER_ADMIN: 'purple',
  ADMIN: 'red',
  MANAGER: 'red',
  PRODUCER: 'green',
  RIDER: 'blue',
};

interface StaffMember {
  id: string;
  name: string;
  phone: string;
  role: UserRole;
}

export default function StaffPage() {
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [role, setRole] = useState<UserRole>('RIDER');
  const [status, setStatus] = useState('');

  useEffect(() => {
    loadStaff();
  }, []);

  async function loadStaff() {
    try {
      const res = await apiFetch<{ staff: StaffMember[] }>('/api/staff');
      setStaff(res.staff);
    } catch {
      setStatus('Please sign in on Overview first.');
    }
  }

  async function addStaff(e: React.FormEvent) {
    e.preventDefault();
    setStatus('');
    try {
      await apiFetch('/api/riders', {
        method: 'POST',
        body: JSON.stringify({ name, phone, pin, role }),
      });
      setName('');
      setPhone('');
      setPin('');
      setRole('RIDER');
      setStatus('Staff account created.');
      loadStaff();
    } catch {
      setStatus('Could not add user (check phone number uniqueness or PIN length).');
    }
  }

  return (
    <div>
      <PageHeader title="Staff & Role-Based Access" />
      <StatusBanner message={status} />

      <div className="card">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Role</th>
              <th>Login Phone</th>
            </tr>
          </thead>
          <tbody>
            {staff.map((s) => (
              <tr key={s.id}>
                <td>
                  <strong>{s.name}</strong>
                </td>
                <td>
                  <Badge label={s.role} tone={ROLE_TONES[s.role]} />
                </td>
                <td>{s.phone}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0, fontSize: 18 }}>Add Staff Member</h2>
        <form onSubmit={addStaff} style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <input
            placeholder="Name (e.g., Saman - Kitchen)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            style={{ flex: 2, minWidth: 180 }}
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as UserRole)}
            style={{ flex: 1, minWidth: 140 }}
          >
            <option value="RIDER">RIDER (Deliveries)</option>
            <option value="PRODUCER">PRODUCER (Kitchen)</option>
            <option value="MANAGER">MANAGER (Full Ops)</option>
            <option value="ADMIN">ADMIN (Owner)</option>
            <option value="SUPER_ADMIN">SUPER_ADMIN (System)</option>
          </select>
          <input
            placeholder="Phone number"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            required
            style={{ flex: 1, minWidth: 130 }}
          />
          <input
            type="password"
            placeholder="4+ digit PIN"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            required
            minLength={4}
            style={{ flex: 1, minWidth: 120 }}
          />
          <button className="btn" type="submit">
            Add Staff
          </button>
        </form>
      </div>
    </div>
  );
}
