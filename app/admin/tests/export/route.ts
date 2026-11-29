import { q } from '@/lib/db';

export const dynamic = 'force-dynamic';

const cell = (s: string | null) => (s ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>') || '—';

export async function GET() {
  const rows = await q(`SELECT * FROM test_log ORDER BY created_at`);
  const m = (await q(`SELECT
      (SELECT count(*) FROM watches w JOIN products p ON p.id = w.product_id WHERE w.activated_at IS NOT NULL AND NOT p.is_example) AS real_watches,
      (SELECT count(*) FROM alerts WHERE NOT is_example AND email_status IN ('sent','dev_logged')) AS real_alerts,
      (SELECT count(*) FROM alerts WHERE NOT is_example AND clicked_at IS NOT NULL) AS opened,
      (SELECT count(*) FROM alerts WHERE is_example) AS example_alerts`))[0];
  const judged = rows.filter((r) => r.completed_unaided !== null);
  const md = [
    '# CartWise user-test log',
    '',
    `Exported ${new Date().toISOString()}`,
    '',
    `- Participants: ${new Set(rows.map((r) => r.participant)).size}`,
    `- Completed setup unaided: ${judged.length ? `${judged.filter((r) => r.completed_unaided).length}/${judged.length}` : 'not judged'}`,
    `- Confirmed watches on real (non-example) products: ${m.real_watches}`,
    `- Real alerts delivered: ${m.real_alerts} (offers opened from alerts: ${m.opened})`,
    `- Example alerts (synthetic data, not live offers): ${m.example_alerts}`,
    '',
    '| Participant | Task | Unaided | Hesitation or failure | Change made | Retest result |',
    '|---|---|---|---|---|---|',
    ...rows.map((r) => `| ${cell(r.participant)} | ${cell(r.task)} | ${r.completed_unaided === null ? '—' : r.completed_unaided ? 'Yes' : 'No'} | ${cell(r.hesitation)} | ${cell(r.change_made)} | ${cell(r.retest_result)} |`),
    '',
  ].join('\n');
  return new Response(md, {
    headers: { 'Content-Type': 'text/markdown; charset=utf-8', 'Content-Disposition': 'attachment; filename="cartwise-feedback-log.md"' },
  });
}
