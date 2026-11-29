import type { Metadata } from 'next';
import Link from 'next/link';
import './globals.css';

export const metadata: Metadata = {
  title: 'CartWise: get one email when your product hits your price',
  description: 'Pick the exact product you already want, set your target including shipping, and get an alert when a verified offer meets it.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="site">
          <div className="wrap">
            <Link href="/" className="brand">CartWise</Link>
            <nav>
              <Link href="/">Products</Link>
              <Link href="/watches">My watches</Link>
              <Link href="/how-it-works">How it works</Link>
            </nav>
          </div>
        </header>
        <main><div className="wrap">{children}</div></main>
        <footer className="site">
          <div className="wrap">
            CartWise pilot. US prices in USD, before tax. Prices are checked on a set schedule and can change after checking;
            confirm the final price at the retailer. CartWise does not buy anything for you.
          </div>
        </footer>
      </body>
    </html>
  );
}
