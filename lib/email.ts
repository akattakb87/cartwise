import { q } from './db';
import { appUrl, CHECK_CADENCE, emailIsLive } from './config';
import { formatCents } from './rules';

type Send = { to: string; kind: string; subject: string; html: string; unsubscribeUrl?: string };

export async function sendEmail({ to, kind, subject, html, unsubscribeUrl }: Send): Promise<'sent' | 'dev_logged' | 'failed'> {
  if (!emailIsLive()) {
    await q(`INSERT INTO emails (to_email, kind, subject, html, status) VALUES ($1,$2,$3,$4,'dev_logged')`,
      [to, kind, subject, html]);
    return 'dev_logged';
  }
  try {
    const headers: Record<string, string> = {};
    if (unsubscribeUrl) {
      headers['List-Unsubscribe'] = `<${unsubscribeUrl}>`;
    }
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.EMAIL_FROM, to, subject, html, headers }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body?.message || `Resend HTTP ${res.status}`);
    await q(`INSERT INTO emails (to_email, kind, subject, html, status, provider_id) VALUES ($1,$2,$3,$4,'sent',$5)`,
      [to, kind, subject, html, body.id ?? null]);
    return 'sent';
  } catch (e: any) {
    await q(`INSERT INTO emails (to_email, kind, subject, html, status, error) VALUES ($1,$2,$3,$4,'failed',$5)`,
      [to, kind, subject, html, String(e?.message ?? e)]);
    return 'failed';
  }
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

function layout(body: string, footer = '') {
  return `<!doctype html><html><body style="margin:0;background:#f5f3ee;font-family:Arial,Helvetica,sans-serif;color:#1c1f26">
<div style="max-width:560px;margin:0 auto;padding:28px 20px">
<div style="font-weight:700;font-size:20px;color:#12352c;margin-bottom:18px">CartWise</div>
<div style="background:#fff;border:1px solid #e6e3dc;border-radius:12px;padding:24px">${body}</div>
<div style="font-size:12px;color:#7a7f89;margin-top:16px;line-height:1.5">${footer}</div>
</div></body></html>`;
}

const button = (href: string, label: string) =>
  `<a href="${esc(href)}" style="display:inline-block;background:#0f7b5f;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:700">${esc(label)}</a>`;

export function verifyEmail(link: string, productLabel: string) {
  return {
    subject: 'Confirm your email to start your CartWise watch',
    html: layout(
      `<p style="margin-top:0">Confirm your email to start watching <b>${esc(productLabel)}</b>.</p>
       <p>${button(link, 'Confirm email and start watching')}</p>
       <p style="font-size:13px;color:#5b616d">The link expires in 24 hours. If you didn't ask for this, ignore this email and nothing will happen.</p>`),
  };
}

export function loginEmail(link: string) {
  return {
    subject: 'Your CartWise sign-in link',
    html: layout(
      `<p style="margin-top:0">Use this link to manage your watches.</p><p>${button(link, 'Open my watches')}</p>
       <p style="font-size:13px;color:#5b616d">The link expires in 30 minutes.</p>`),
  };
}

export type AlertEmailData = {
  productLabel: string;
  retailerName: string;
  seller: string;
  priceCents: number;
  shippingCents: number;
  totalCents: number;
  targetCents: number;
  condition: string;
  observedAt: Date;
  clickUrl: string;
  manageUrl: string;
  unsubscribeUrl: string;
  isExample: boolean;
};

export function alertEmail(d: AlertEmailData) {
  const when = d.observedAt.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }) + ' UTC';
  const banner = d.isExample
    ? `<div style="background:#fff3d6;border:1px solid #e0a63a;color:#7a4e00;padding:10px 12px;border-radius:8px;font-weight:700;margin-bottom:14px">EXAMPLE ALERT. This uses synthetic demo data, not a live offer.</div>`
    : '';
  const row = (k: string, v: string) => `<tr><td style="padding:6px 0;color:#5b616d">${k}</td><td style="padding:6px 0;text-align:right"><b>${v}</b></td></tr>`;
  return {
    subject: `${d.isExample ? '[Example] ' : ''}Target met: ${d.productLabel} at ${formatCents(d.totalCents)}`,
    html: layout(
      `${banner}<p style="margin-top:0;font-size:13px;letter-spacing:.08em;color:#0f7b5f;font-weight:700">TARGET MET</p>
       <p style="font-size:18px;margin:0 0 14px"><b>${esc(d.productLabel)}</b></p>
       <table style="width:100%;border-collapse:collapse;font-size:15px">
         ${row('Price', formatCents(d.priceCents))}
         ${row('Shipping', d.shippingCents === 0 ? 'Free' : formatCents(d.shippingCents))}
         ${row('Total before tax', formatCents(d.totalCents))}
         ${row('Your target', formatCents(d.targetCents))}
         ${row('Condition', esc(d.condition === 'new' ? 'New' : d.condition))}
         ${row('Retailer / seller', esc(`${d.retailerName}${d.seller ? ' / ' + d.seller : ''}`))}
         ${row('Checked', when)}
       </table>
       <p style="font-size:14px;color:#3b404c">Why you're getting this: the listing was confirmed as your exact model and configuration, in stock, with known shipping, and the total before tax is at or below your target.</p>
       <p>${button(d.clickUrl, 'Review the offer at the retailer')}</p>
       <p style="font-size:13px;color:#5b616d">Prices can change after they're checked. Confirm the final price at checkout.</p>`,
      `${esc(CHECK_CADENCE)}<br><a href="${esc(d.manageUrl)}" style="color:#5b616d">Pause or delete this watch</a> · <a href="${esc(d.unsubscribeUrl)}" style="color:#5b616d">Unsubscribe from all CartWise emails</a>`),
  };
}

export const links = {
  verify: (t: string) => `${appUrl()}/verify?token=${encodeURIComponent(t)}`,
  login: (t: string) => `${appUrl()}/signin/confirm?token=${encodeURIComponent(t)}`,
  unsubscribe: (t: string) => `${appUrl()}/unsubscribe?token=${encodeURIComponent(t)}`,
  click: (alertId: string) => `${appUrl()}/r/${alertId}`,
  manage: () => `${appUrl()}/watches`,
};
