import { getUser, rest } from './_lib.js';
const stripe = (path, params) =>
  fetch(`https://api.stripe.com/v1/${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params),
  }).then(async (r) => ({ ok: r.ok, j: await r.json() }));
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  const user = await getUser(req);
  if (!user) return res.status(401).json({ error: 'Unauthorized' });
  const origin = `https://${req.headers.host}`;
  let out;
  if (req.query?.portal) {
    const [p] = await rest(`profiles?id=eq.${user.id}&select=stripe_customer_id`);
    if (!p?.stripe_customer_id) return res.status(400).json({ error: 'No active subscription' });
    out = await stripe('billing_portal/sessions', { customer: p.stripe_customer_id, return_url: origin });
  } else {
    out = await stripe('checkout/sessions', {
      mode: 'subscription', 'line_items[0][price]': process.env.STRIPE_PRICE_ID, 'line_items[0][quantity]': '1',
      client_reference_id: user.id, customer_email: user.email, success_url: `${origin}/?paid=1`, cancel_url: origin,
    });
  }
  return out.ok ? res.json({ url: out.j.url }) : res.status(502).json({ error: 'Payment provider error' });
}
