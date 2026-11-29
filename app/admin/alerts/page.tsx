import { q } from '@/lib/db';
import { formatCents } from '@/lib/rules';
import { absTime } from '@/lib/format';

export default async function Alerts({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  const { email } = await searchParams;
  const alerts = await q(
    `SELECT a.*, a.target_cents AS alert_target, u.email, p.brand, p.model, w.target_cents FROM alerts a
     JOIN watches w ON w.id = a.watch_id JOIN users u ON u.id = w.user_id JOIN products p ON p.id = w.product_id
     ORDER BY a.created_at DESC LIMIT 100`);
  const emails = await q(`SELECT id, to_email, kind, subject, status, error, created_at FROM emails ORDER BY created_at DESC LIMIT 100`);
  const shown = email ? (await q(`SELECT * FROM emails WHERE id = $1`, [email]))[0] : null;
  return (
    <>
      <h1>Alerts</h1>
      <table>
        <thead><tr><th>Sent</th><th>To</th><th>Product</th><th>Total / target</th><th>Email</th><th>Opened offer</th></tr></thead>
        <tbody>
          {alerts.map((a) => (
            <tr key={a.id}>
              <td className="small">{absTime(a.created_at)}</td><td>{a.email}</td>
              <td>{a.brand} {a.model} {a.is_example && <span className="badge amber">Example</span>}</td>
              <td>{formatCents(a.total_cents)} / {formatCents(a.alert_target ?? a.target_cents)}</td>
              <td><span className={`badge ${a.email_status === 'failed' ? 'red' : a.email_status === 'sent' ? 'green' : 'amber'}`}>{a.email_status}</span></td>
              <td>{a.clicked_at ? absTime(a.clicked_at) : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>Email log</h2>
      {shown && (
        <div className="card stack">
          <div className="spread"><b>{shown.subject}</b><a href="/admin/alerts">Close</a></div>
          <iframe srcDoc={shown.html} style={{ width: '100%', height: 560, border: '1px solid var(--line)', borderRadius: 8 }} sandbox="allow-popups allow-popups-to-escape-sandbox" />
        </div>
      )}
      <table>
        <thead><tr><th>When</th><th>To</th><th>Kind</th><th>Subject</th><th>Status</th></tr></thead>
        <tbody>
          {emails.map((e) => (
            <tr key={e.id}>
              <td className="small">{absTime(e.created_at)}</td><td>{e.to_email}</td><td>{e.kind}</td>
              <td><a href={`/admin/alerts?email=${e.id}`}>{e.subject}</a></td>
              <td><span className={`badge ${e.status === 'failed' ? 'red' : e.status === 'sent' ? 'green' : 'amber'}`}>{e.status}</span>
                {e.error && <div className="tiny" style={{ color: 'var(--red)' }}>{e.error}</div>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
