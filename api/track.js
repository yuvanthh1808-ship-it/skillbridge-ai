import { SB, sbh, getUser } from './_lib.js';

const allowed = new Set([
  'app_open','login','signup','feature_dash','feature_resume',
  'feature_jobs','feature_gap','feature_road','feature_plan'
]);

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const user = await getUser(req);
    if (!user?.id) return res.status(401).json({ error: 'Sign in required' });
    const event_name = typeof req.body?.event_name === 'string' ? req.body.event_name : '';
    if (!allowed.has(event_name)) return res.status(400).json({ error: 'Invalid event' });
    const response = await fetch(`${SB}/rest/v1/analytics_events`, {
      method: 'POST',
      headers: { ...sbh, Prefer: 'return=minimal' },
      body: JSON.stringify({ user_id: user.id, event_name })
    });
    if (!response.ok) return res.status(502).json({ error: 'Could not record activity' });
    return res.status(200).json({ ok: true });
  } catch {
    return res.status(500).json({ error: 'Temporary server error' });
  }
}
