import type { Metadata } from 'next';
import { NavHeader } from '@/components/NavHeader';
import './globals.css';

export const metadata: Metadata = {
  title: 'BusinessFriend — Producer Dashboard',
  description: 'Daily food production, rider dispatch, billing, and cash reconciliation.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <NavHeader />
        <main className="container">{children}</main>
      </body>
    </html>
  );
}
