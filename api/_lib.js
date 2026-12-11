export const SB = process.env.SUPABASE_URL;
const SK = process.env.SUPABASE_SERVICE_KEY;
export const sbh = { apikey: SK, Authorization: `Bearer ${SK}`, 'Content-Type': 'application/json' };
export async function getUser(req) {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  if (!token) return null;
  const r = await fetch(`${SB}/auth/v1/user`, { headers: { Authorization: `Bearer ${token}`, apikey: process.env.SUPABASE_ANON_KEY } });
  return r.ok ? r.json() : null;
}
export const rest = (path, opt = {}) =>
  fetch(`${SB}/rest/v1/${path}`, { headers: sbh, ...opt }).then((r) => r.text()).then((t) => (t ? JSON.parse(t) : null));
