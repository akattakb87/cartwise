import { one, q } from '@/lib/db';
import { DECISION_LABELS, type Decision } from '@/lib/rules';
import { emailIsLive, STALE_HOURS } from '@/lib/config';
import { timeAgo } from '@/lib/format';

export default async function AdminHome() {
  const m = await one(`
    SELECT
      (SELECT count(*) FROM users WHERE verified_at IS NOT NULL) AS verified_users,
      (SELECT count(*) FROM watches) AS watches_created,
      (SELECT count(*) FROM watches w JOIN users u ON u.id = w.user_id WHERE u.verified_at IS NOT NULL AND w.activated_at IS NOT NULL) AS watches_verified,
      (SELECT count(*) FROM watches WHERE status = 'active' AND deleted_at IS NULL) AS watches_active,
      (SELECT count(*) FROM alerts WHERE email_status IN ('sent','dev_logged') AND NOT is_example) AS alerts_real,
      (SELECT count(*) FROM alerts WHERE email_status IN ('sent','dev_logged') AND is_example) AS alerts_example,
      (SELECT count(*) FROM alerts WHERE clicked_at IS NOT NULL AND NOT is_example) AS alerts_clicked,
      (SELECT count(*) FROM users WHERE unsubscribed_at IS NOT NULL) AS unsubscribed,
      (SELECT count(*) FROM watches WHERE deleted_at IS NOT NULL) AS deleted,
      (SELECT count(*) FROM deal_clicks dc JOIN observations o ON o.id = dc.observation_id WHERE NOT o.is_example) AS deal_clicks,
      (SELECT count(*) FROM products WHERE active AND NOT is_example) AS real_products,
      (SELECT count(*) FROM deals WHERE status = 'published' AND (expires_at IS NULL OR expires_at > now())) AS live_deals,
      (SELECT count(*) FROM deals WHERE source = 'auto' AND status = 'published') AS auto_deals,
      (SELECT count(*) FROM coupons WHERE status = 'published' AND (expires_at IS NULL OR expires_at > now())) AS live_coupons,
      (SELECT count(*) FROM outbound_clicks WHERE created_at > now() - interval '7 days') AS clicks_7d`);
  const reasons = await q<{ decision: Decision; n: string }>(
    `SELECT decision, count(*) AS n FROM evaluations GROUP BY decision ORDER BY count(*) DESC`);
  const freshness = await q(
    `SELECT p.brand, p.model, p.is_example, max(o.observed_at) AS last
     FROM products p LEFT JOIN observations o ON o.product_id = p.id WHERE p.active
     GROUP BY p.id ORDER BY max(o.observed_at) NULLS FIRST`);

  const kpi = (label: string, v: unknown) => <div className="kpi"><b>{String(v)}</b><span className="muted small">{label}</span></div>;
  return (
    <>
      <h1>Pilot metrics</h1>
      {!emailIsLive() && <div className="notice example">Email is in development mode: messages are logged under Alerts &amp; emails, not sent. Set RESEND_API_KEY and EMAIL_FROM to send real email.</div>}
      <div className="kpis">
        {kpi('Live deals', m.live_deals)}
        {kpi('Auto-posted deals', m.auto_deals)}
        {kpi('Live coupons', m.live_coupons)}
        {kpi('Deal/coupon clicks (7 days)', m.clicks_7d)}
        {kpi('Verified users', m.verified_users)}
        {kpi('Watches created', m.watches_created)}
        {kpi('Watches confirmed', m.watches_verified)}
        {kpi('Active now', m.watches_active)}
        {kpi('Real alerts sent', m.alerts_real)}
        {kpi('Real alerts opened', m.alerts_clicked)}
        {kpi('Example alerts', m.alerts_example)}
        {kpi('Unsubscribed', m.unsubscribed)}
        {kpi('Watches deleted', m.deleted)}
        {kpi('Deal clicks to retailers', m.deal_clicks)}
        {kpi('Real products listed', m.real_products)}
      </div>

      <h2>Price-check freshness</h2>
      <table>
        <thead><tr><th>Product</th><th>Last checked</th><th></th></tr></thead>
        <tbody>
          {freshness.map((f, i) => {
            const stale = !f.last || Date.now() - new Date(f.last).getTime() > STALE_HOURS * 3600_000;
            return (
              <tr key={i}>
                <td>{f.brand} {f.model} {f.is_example && <span className="badge amber">Example</span>}</td>
                <td>{f.last ? timeAgo(f.last) : 'Never'}</td>
                <td>{stale ? <span className="badge red">Needs a check</span> : <span className="badge green">Fresh</span>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <h2>Alert-engine decisions</h2>
      <p className="muted small">Each (watch, price check) pair is counted once per decision. Suppressions show where trust rules stopped an alert.</p>
      <table>
        <thead><tr><th>Decision</th><th>Count</th></tr></thead>
        <tbody>{reasons.map((r) => <tr key={r.decision}><td>{DECISION_LABELS[r.decision] ?? r.decision}</td><td>{r.n}</td></tr>)}</tbody>
      </table>
    </>
  );
}
