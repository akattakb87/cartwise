import Link from 'next/link';
import DealItem from './DealItem';
import FeedSidebar from './FeedSidebar';
import type { DealRow } from '@/lib/feed';

/** Feed layout used by home, free, category and store pages. */
export default function DealFeed({ title, intro, deals, tabs, active, empty, pageLinks, before }: {
  title: string; intro?: React.ReactNode; deals: DealRow[];
  tabs?: { key: string; label: string; href: string }[]; active?: string; empty?: React.ReactNode;
  pageLinks?: { prev?: string; next?: string }; before?: React.ReactNode;
}) {
  return (
    <div className="feed-layout">
      <div className="feed-main">
        <h1>{title}</h1>
        {intro && <div className="lead small" style={{ marginBottom: 14 }}>{intro}</div>}
        {before}
        {tabs && (
          <div className="chips" role="tablist">
            {tabs.map((t) => <Link key={t.key} href={t.href} className={`chip ${active === t.key ? 'on' : ''}`} role="tab" aria-selected={active === t.key}>{t.label}</Link>)}
          </div>
        )}
        {deals.length === 0 ? (
          <div className="card muted">{empty ?? 'No deals here yet.'}</div>
        ) : (
          <div className="deal-list">{deals.map((d) => <DealItem key={d.id} d={d} />)}</div>
        )}
        {pageLinks && (pageLinks.prev || pageLinks.next) && (
          <div className="spread" style={{ marginTop: 16 }}>
            {pageLinks.prev ? <Link href={pageLinks.prev} className="btn secondary">← Newer</Link> : <span />}
            {pageLinks.next ? <Link href={pageLinks.next} className="btn secondary">Older →</Link> : <span />}
          </div>
        )}
      </div>
      <FeedSidebar />
    </div>
  );
}
