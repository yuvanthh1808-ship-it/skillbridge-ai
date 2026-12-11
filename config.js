export default function handler(req, res) {
  res.setHeader('Content-Type', 'application/javascript');
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.send(`window.SB_CONFIG=${JSON.stringify({ url: process.env.SUPABASE_URL, anon: process.env.SUPABASE_ANON_KEY })};`);
}
