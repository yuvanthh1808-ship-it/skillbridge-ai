import { SB, sbh, getUser } from './_lib.js';

async function rows(path, maxRows = 5000) {
  const out = [];
  const pageSize = 1000;
  for (let start = 0; start < maxRows; start += pageSize) {
    const end = Math.min(start + pageSize, maxRows) - 1;
    const r = await fetch(`${SB}/rest/v1/${path}`, {
      headers: { ...sbh, Range: `${start}-${end}`, 'Range-Unit': 'items' },
      cache: 'no-store'
    });
    if (!r.ok) throw new Error('Admin data unavailable');
    const page = await r.json();
    out.push(...page);
    if (page.length < pageSize) return out;
  }
  return out;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const user = await getUser(req);
    if (!user?.id) return res.status(401).json({ error: 'Sign in required' });

    const roleResponse = await fetch(
      `${SB}/rest/v1/profiles?id=eq.${encodeURIComponent(user.id)}&select=role`,
      { headers: sbh, cache: 'no-store' }
    );
    if (!roleResponse.ok) return res.status(502).json({ error: 'Could not verify account role' });
    const roleRows = await roleResponse.json();
    if (roleRows[0]?.role !== 'admin') return res.status(403).json({ error: 'Admin access required' });

    const [profiles, usage] = await Promise.all([
      rows('profiles?select=id,name,email,college,role,plan,created_at,stripe_customer_id&order=created_at.desc'),
      rows(`ai_usage?select=user_id,kind,count,month&month=eq.${new Date().toISOString().slice(0, 7)}`)
    ]);

    const plans = {
      free: profiles.filter(p => p.plan === 'free').length,
      premium: profiles.filter(p => p.plan === 'premium').length,
      college: profiles.filter(p => p.plan === 'college').length,
      other: profiles.filter(p => !['free', 'premium', 'college'].includes(p.plan)).length
    };
    const healthChecks = await Promise.all([
      fetch(`${SB}/rest/v1/profiles?select=id&limit=1`, { headers: sbh, cache: 'no-store' }).then(r => r.ok),
      fetch(`${SB}/rest/v1/analytics_events?select=id&limit=1`, { headers: sbh, cache: 'no-store' }).then(r => r.ok)
    ]);

    return res.status(200).json({
      generatedAt: new Date().toISOString(),
      totals: { users: profiles.length, free: plans.free, premium: plans.premium, college: plans.college, other: plans.other },
      users: profiles.slice(0, 200).map(p => ({
        id: p.id, name: p.name || '—', email: p.email || '—',
        college: p.college || '—', role: p.role || 'student',
        plan: p.plan || 'unknown', createdAt: p.created_at,
        billingCustomerLinked: Boolean(p.stripe_customer_id)
      })),
      usageThisMonth: usage.reduce((sum, row) => sum + Number(row.count || 0), 0),
      health: {
        authentication: 'healthy',
        database: healthChecks[0] ? 'healthy' : 'degraded',
        analytics: healthChecks[1] ? 'healthy' : 'degraded',
        billing: 'not_connected'
      },
      revenue: {
        amount: null,
        currency: 'INR',
        status: 'not_connected',
        note: 'No verified payment-provider transactions are connected. Revenue is intentionally not estimated from plan labels.'
      },
      billingNote: 'Plan labels are read from profiles and are not proof of an active paid subscription.'
    });
  } catch (error) {
    return res.status(500).json({ error: error.message || 'Could not load admin control center' });
  }
}
