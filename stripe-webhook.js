import crypto from 'node:crypto';
import { rest } from './_lib.js';
export const config = { api: { bodyParser: false } };
const raw = (req) => new Promise((ok, no) => { const c = []; req.on('data', (d) => c.push(d)); req.on('end', () => ok(Buffer.concat(c))); req.on('error', no); });
export default async function handler(req, res) {
  const body = await raw(req);
  const h = Object.fromEntries((req.headers['stripe-signature'] || '').split(',').map((p) => p.split('=')));
  const exp = crypto.createHmac('sha256', process.env.STRIPE_WEBHOOK_SECRET).update(`${h.t}.${body}`).digest('hex');
  const good = h.v1 && h.v1.length === exp.length && crypto.timingSafeEqual(Buffer.from(h.v1), Buffer.from(exp));
  if (!good || Math.abs(Date.now() / 1000 - Number(h.t)) > 300) return res.status(400).end();
  const ev = JSON.parse(body), o = ev.data.object;
  const patch = (q, d) => rest(`profiles?${q}`, { method: 'PATCH', body: JSON.stringify(d) });
  if (ev.type === 'checkout.session.completed' && o.client_reference_id) await patch(`id=eq.${o.client_reference_id}`, { plan: 'premium', stripe_customer_id: o.customer });
  if (ev.type === 'customer.subscription.deleted') await patch(`stripe_customer_id=eq.${o.customer}`, { plan: 'free' });
  res.json({ received: true });
}
