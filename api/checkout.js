import { getUser, rest } from './_lib.js';
const stripe = (path, params) => fetch(`https://api.stripe.com/v1/${path}`, {
  method:'POST',
  headers:{Authorization:`Bearer ${process.env.STRIPE_SECRET_KEY}`,'Content-Type':'application/x-www-form-urlencoded'},
  body:new URLSearchParams(params)
}).then(async r=>({ok:r.ok,j:await r.json()}));
export default async function handler(req,res){
 if(req.method!=='POST')return res.status(405).end();
 const user=await getUser(req);if(!user)return res.status(401).json({error:'Sign in required'});
 if(!process.env.STRIPE_SECRET_KEY)return res.status(503).json({error:'Stripe is not configured yet.'});
 const origin='https://'+req.headers.host;
 if(req.query?.portal){
  const [p]=await rest(`profiles?id=eq.${encodeURIComponent(user.id)}&select=stripe_customer_id`);
  if(!p?.stripe_customer_id)return res.status(400).json({error:'No Stripe customer is linked to this account yet.'});
  const out=await stripe('billing_portal/sessions',{customer:p.stripe_customer_id,return_url:origin});
  return out.ok?res.json({url:out.j.url}):res.status(502).json({error:out.j?.error?.message||'Could not open billing portal.'});
 }
 const interval=req.body?.interval==='year'?'year':'month';
 const price=interval==='year'?(process.env.STRIPE_YEARLY_PRICE_ID||''):(process.env.STRIPE_MONTHLY_PRICE_ID||process.env.STRIPE_PRICE_ID||'');
 if(!price)return res.status(503).json({error:`The ${interval}ly Premium price is not configured in Vercel yet.`});
 const out=await stripe('checkout/sessions',{
  mode:'subscription','line_items[0][price]':price,'line_items[0][quantity]':'1',
  client_reference_id:user.id,customer_email:user.email,
  'metadata[user_id]':user.id,'subscription_data[metadata][user_id]':user.id,
  success_url:origin+'/?paid=1',cancel_url:origin+'/?canceled=1'
 });
 return out.ok?res.json({url:out.j.url}):res.status(502).json({error:out.j?.error?.message||'Payment provider error'});
}
