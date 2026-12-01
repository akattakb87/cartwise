import Link from 'next/link';

export const dynamic = 'force-dynamic';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="stack">
      <div className="row small" style={{ borderBottom: '1px solid var(--line)', paddingBottom: 10 }}>
        <b>Admin</b>
        <Link href="/admin">Metrics</Link>
        <Link href="/admin/deals">Deals</Link>
        <Link href="/admin/coupons">Coupons</Link>
        <Link href="/admin/observations">Price checks</Link>
        <Link href="/admin/sources">Live price sources</Link>
        <Link href="/admin/feeds">Affiliate feeds</Link>
        <Link href="/admin/import">Bulk import</Link>
        <Link href="/admin/catalog">Products &amp; retailers</Link>
        <Link href="/admin/alerts">Alerts &amp; emails</Link>
        <Link href="/admin/tests">User-test log</Link>
      </div>
      {children}
    </div>
  );
}
