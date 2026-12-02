'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { UserRole } from '@businessfriend/shared';
import { Badge } from './Badge';

interface StoredUser {
  name?: string;
  role?: UserRole;
  producerName?: string;
}

export function NavHeader() {
  const pathname = usePathname();
  const [user, setUser] = useState<StoredUser | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem('bf_user');
      setUser(raw ? (JSON.parse(raw) as StoredUser) : null);
    } catch {
      setUser(null);
    }
  }, [pathname]);

  const isSuperAdmin = user?.role === 'SUPER_ADMIN';

  return (
    <header
      style={{
        background: '#ffffff',
        borderBottom: '1px solid #e2e8f0',
        padding: '12px 24px',
      }}
    >
      <div
        style={{
          maxWidth: 1120,
          margin: '0 auto',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <strong style={{ fontSize: 18, color: '#ea580c' }}>BusinessFriend</strong>
          {user?.producerName && (
            <span style={{ fontSize: 13, color: '#64748b' }}>· {user.producerName}</span>
          )}
          {user?.role && <Badge label={user.role} tone={isSuperAdmin ? 'purple' : 'gray'} />}
        </div>

        <nav style={{ display: 'flex', gap: 20, fontSize: 14, fontWeight: 500, flexWrap: 'wrap' }}>
          <Link href="/" style={{ color: '#0f172a', textDecoration: 'none' }}>
            Overview
          </Link>
          <Link href="/inventory" style={{ color: '#0f172a', textDecoration: 'none' }}>
            Inventory &amp; Dispatch
          </Link>
          <Link href="/outlets" style={{ color: '#0f172a', textDecoration: 'none' }}>
            Outlets &amp; Pricing
          </Link>
          <Link href="/riders" style={{ color: '#0f172a', textDecoration: 'none' }}>
            Staff &amp; Roles
          </Link>
          <Link href="/reconciliation" style={{ color: '#0f172a', textDecoration: 'none' }}>
            Reconciliation
          </Link>
          {isSuperAdmin && (
            <Link href="/businesses" style={{ color: '#5b21b6', fontWeight: 700, textDecoration: 'none' }}>
              Businesses
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
