import type { Metadata } from 'next';
import Link from 'next/link';
import { readList } from '@/lib/list';
import './globals.css';

export const metadata: Metadata = {
  title: 'CartWise: today\u2019s best deals, coupon codes and verified prices',
  description: 'Hand-picked and price-verified deals, coupon codes by store, freebies, and price-drop alerts on the exact products you want.',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const listCount = (await readList()).length;
  return (
    <html lang="en">
      <body>
        <header className="site">
          <div className="wrap">
            <Link href="/" className="brand">CartWise</Link>
            <nav>
              <Link href="/">Deals</Link>
              <Link href="/coupons">Coupons</Link>
              <Link href="/stores">Stores</Link>
              <Link href="/free">Free stuff</Link>
              <Link href="/tracker">Price tracker</Link>
              <Link href="/list">My list{listCount ? ` (${listCount})` : ''}</Link>
              <Link href="/watches">Alerts</Link>
            </nav>
          </div>
        </header>
        <main><div className="wrap">{children}</div></main>
        <footer className="site">
          <div className="wrap">
            CartWise pilot. US prices in USD, before tax. Prices are checked on a set schedule and can change after checking;
            confirm the final price at the retailer. CartWise does not buy anything for you. Some links to retailers are affiliate links:
            CartWise may earn a commission at no extra cost to you, and that never changes which deal is shown as best.
          </div>
        </footer>
      </body>
    </html>
  );
}
