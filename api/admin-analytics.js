import { SB, sbh, getUser } from './_lib.js';

async function rows(path) {
  const r = await fetch(`${SB}/rest/v1/${path}`, { headers: { ...sbh, 'Accept': 'application/json' } });
  if (!r.ok) throw new Error('Analytics data unavailable');
  return r.json();
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const user = await getUser(req);
  if (!user?.id) return res.status(401).json({ error: 'Sign in required' });
  try {
    const own = await rows(`profiles?select=role&id=eq.${encodeURIComponent(user.id)}&limit=1`);
    if (own?.[0]?.role !== 'admin') return res.status(403).json({ error: 'Admin access required' });

    const [profiles, events, leads] = await Promise.all([
      rows('profiles?select=created_at,role&limit=10000'),
      rows('analytics_events?select=user_id,event_name,created_at&order=created_at.desc&limit=10000'),
      rows('leads?select=lead_type,created_at&limit=10000')
    ]);
    const now = Date.now();
    const days = n => now - n * 86400000;
    const date = v => new Date(v).getTime();
    const last7 = events.filter(e => date(e.created_at) >= days(7));
    const last30Profiles = profiles.filter(p => p.role === 'student' && date(p.created_at) >= days(30));
    const dayLabels = Array.from({length:14}, (_,i) => {
      const d = new Date(days(13-i)); return d.toISOString().slice(0,10);
    });
    const daily = dayLabels.map(day => ({
      day: day.slice(5), count: events.filter(e => e.created_at.slice(0,10) === day).length
    }));
    const featureNames = ['feature_resume','feature_jobs','feature_gap','feature_road','feature_plan'];
    const features = featureNames.map(name => ({
      name: ({feature_resume:'Resume',feature_jobs:'Internships',feature_gap:'Skill Gap',feature_road:'Roadmap',feature_plan:'Plan & Usage'})[name],
      count: events.filter(e => e.event_name === name).length
    }));
    const countLead = type => leads.filter(l => l.lead_type === type).length;
    return res.status(200).json({
      totals: {
        students: profiles.filter(p => p.role === 'student').length,
        registrations30d: last30Profiles.length,
        activeUsers7d: new Set(last7.map(e => e.user_id)).size,
        events30d: events.filter(e => date(e.created_at) >= days(30)).length,
        premiumWaitlist: countLead('premium'),
        collegeEnquiries: countLead('college')
      },
      daily,
      features
    });
  } catch (error) {
    return res.status(502).json({ error: 'Could not load analytics right now' });
  }
}
