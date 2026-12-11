import { SB, sbh } from './_lib.js';

const clean = (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : '';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const body = req.body || {};
  // Quietly accept honeypot submissions without storing them.
  if (clean(body.website, 200)) return res.status(200).json({ ok: true });

  const lead_type = clean(body.lead_type, 20);
  const contact_name = clean(body.contact_name, 100);
  const email = clean(body.email, 254).toLowerCase();
  const organization = clean(body.organization, 160);
  const student_count = clean(body.student_count, 30);
  const message = clean(body.message, 1000);

  if (!['college', 'premium'].includes(lead_type)) return res.status(400).json({ error: 'Invalid enquiry type.' });
  if (contact_name.length < 2) return res.status(400).json({ error: 'Enter your name.' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Enter a valid email address.' });
  if (lead_type === 'college' && organization.length < 2) return res.status(400).json({ error: 'Enter your college name.' });

  try {
    const r = await fetch(`${SB}/rest/v1/leads`, {
      method: 'POST',
      headers: { ...sbh, Prefer: 'return=minimal' },
      body: JSON.stringify({ lead_type, contact_name, email, organization, student_count, message })
    });
    if (!r.ok) {
      const detail = await r.text();
      return res.status(502).json({ error: 'Could not save your enquiry. Please try again.', detail: detail.slice(0, 300) });
    }
    return res.status(200).json({ ok: true });
  } catch (error) {
    return res.status(500).json({ error: 'Temporary server error. Please try again.' });
  }
}
