import { SB, sbh, getUser } from './_lib.js';

async function rows(path) {
  const out = [];
  const pageSize = 1000;
  for (let start = 0; start < 100000; start += pageSize) {
    const end = start + pageSize - 1;
    const r = await fetch(`${SB}/rest/v1/${path}`, {
      headers: { ...sbh, Range: `${start}-${end}`, 'Range-Unit': 'items' },
      cache: 'no-store'
    });
    if (!r.ok) throw new Error('Analytics data unavailable');
    const page = await r.json();
    out.push(...page);
    if (page.length < pageSize) return out;
  }
  throw new Error('Analytics dataset exceeded the safe retrieval limit');
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const user = await getUser(req);
    if (!user?.id) return res.status(401).json({ error: 'Sign in required' });

    const profileResponse = await fetch(
      `${SB}/rest/v1/profiles?id=eq.${encodeURIComponent(user.id)}&select=role`,
      { headers: sbh, cache: 'no-store' }
    );
    if (!profileResponse.ok) return res.status(502).json({ error: 'Could not verify account role' });
    const profile = (await profileResponse.json())[0];
    if (profile?.role !== 'admin') return res.status(403).json({ error: 'Admin access required' });

    const [profiles, events, leads] = await Promise.all([
      rows('profiles?select=id,created_at,role,plan'),
      rows(`analytics_events?select=user_id,event_name,created_at&created_at=gte.${encodeURIComponent(new Date(Date.now() - 30 * 86400000).toISOString())}&order=created_at.desc`),
      rows('leads?select=lead_type,created_at')
    ]);

    const now = Date.now();
    const since = days => now - days * 86400000;
    const recent = (items, days) => items.filter(x => x.created_at && new Date(x.created_at).getTime() >= since(days));
    const active7 = new Set(recent(events, 7).map(x => x.user_id)).size;
    const active30 = new Set(recent(events, 30).map(x => x.user_id)).size;
    const signup7 = profiles.filter(x => x.created_at && new Date(x.created_at).getTime() >= since(7)).length;
    const signup30 = profiles.filter(x => x.created_at && new Date(x.created_at).getTime() >= since(30)).length;
    const featureNames = {
      feature_dash: 'Dashboard', feature_resume: 'Resume',
      feature_jobs: 'Internships', feature_gap: 'Skill Gap',
      feature_road: 'Roadmap', feature_plan: 'Plan & Usage'
    };
    const featureUsage = Object.entries(featureNames).map(([key, label]) => ({
      feature: label,
      events30d: recent(events, 30).filter(x => x.event_name === key).length
    }));
    const countLead = type => leads.filter(x => x.lead_type === type).length;
    const byDay = Array.from({ length: 7 }, (_, i) => {
      const day = new Date(now - (6 - i) * 86400000);
      const key = day.toISOString().slice(0, 10);
      return { date: key, registrations: profiles.filter(x => x.created_at?.slice(0, 10) === key).length };
    });

    return res.status(200).json({
      generatedAt: new Date(now).toISOString(),
      registrations: profiles.length,
      registrations7d: signup7,
      registrations30d: signup30,
      activeUsers7d: active7,
      activeUsers30d: active30,
      premiumUsers: profiles.filter(x => x.plan === 'premium').length,
      collegeUsers: profiles.filter(x => x.plan === 'college').length,
      studentUsers: profiles.filter(x => x.role === 'student').length,
      premiumWaitlist: countLead('premium'),
      collegeEnquiries: countLead('college'),
      featureUsage,
      registrationsByDay: byDay,
      trackedEvents: events.length,
      dataNote: 'Activity metrics cover the last 30 days. Older activity is not reconstructed.'
    });
  } catch (error) {
    return res.status(500).json({ error: error.message || 'Could not load analytics' });
  }
}
