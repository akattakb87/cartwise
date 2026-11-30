import type { Metadata } from 'next';
import Link from 'next/link';
import { readList } from '@/lib/list';
import './globals.css';

export const metadata: Metadata = {
  title: 'CartWise: the best verified deal on everything on your shopping list',
  description: 'Pick the exact product you already want, set your target including shipping, and get an alert when a verified offer meets it.',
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
              <Link href="/list">My list{listCount ? ` (${listCount})` : ''}</Link>
              <Link href="/watches">Alerts</Link>
              <Link href="/how-it-works">How it works</Link>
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
