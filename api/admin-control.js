import { SB, sbh, getUser } from './_lib.js';
async function rows(path,maxRows=5000){
 const out=[],size=1000;
 for(let start=0;start<maxRows;start+=size){
  const end=Math.min(start+size,maxRows)-1;
  const r=await fetch(`${SB}/rest/v1/${path}`,{headers:{...sbh,Range:`${start}-${end}`,'Range-Unit':'items'},cache:'no-store'});
  if(!r.ok) throw new Error('Admin data unavailable');
  const page=await r.json();out.push(...page);if(page.length<size)return out;
 }return out;
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='GET')return res.status(405).json({error:'Method not allowed'});
 try{
  const user=await getUser(req);if(!user?.id)return res.status(401).json({error:'Sign in required'});
  const roleResponse=await fetch(`${SB}/rest/v1/profiles?id=eq.${encodeURIComponent(user.id)}&select=role`,{headers:sbh,cache:'no-store'});
  if(!roleResponse.ok)return res.status(502).json({error:'Could not verify account role'});
  if((await roleResponse.json())[0]?.role!=='admin')return res.status(403).json({error:'Admin access required'});
  const [profiles,usage,subs,payments]=await Promise.all([
   rows('profiles?select=id,name,email,college,role,plan,created_at,stripe_customer_id&order=created_at.desc'),
   rows(`ai_usage?select=user_id,kind,count,month&month=eq.${new Date().toISOString().slice(0,7)}`),
   rows('stripe_subscriptions?select=stripe_subscription_id,user_id,status,price_id,currency,unit_amount,interval,current_period_end,cancel_at_period_end,updated_at&order=updated_at.desc'),
   rows('stripe_payments?select=stripe_invoice_id,user_id,amount_paid,currency,status,paid_at,created_at&order=created_at.desc')
  ]);
  const plans={free:profiles.filter(p=>p.plan==='free').length,premium:profiles.filter(p=>p.plan==='premium').length,college:profiles.filter(p=>p.plan==='college').length,other:profiles.filter(p=>!['free','premium','college'].includes(p.plan)).length};
  const paid=payments.filter(p=>p.status==='paid');
  const monthKey=new Date().toISOString().slice(0,7);
  const monthly=paid.filter(p=>p.paid_at?.slice(0,7)===monthKey);
  const amount=items=>items.filter(p=>(p.currency||'inr').toLowerCase()==='inr').reduce((s,p)=>s+Number(p.amount_paid||0),0);
  const healthChecks=await Promise.all([
   fetch(`${SB}/rest/v1/profiles?select=id&limit=1`,{headers:sbh,cache:'no-store'}).then(r=>r.ok),
   fetch(`${SB}/rest/v1/analytics_events?select=id&limit=1`,{headers:sbh,cache:'no-store'}).then(r=>r.ok)
  ]);
  const active=subs.filter(s=>['active','trialing'].includes(s.status)).length;
  const result={
   generatedAt:new Date().toISOString(),
   totals:{users:profiles.length,...plans},
   users:profiles.slice(0,200).map(p=>({id:p.id,name:p.name||'—',email:p.email||'—',college:p.college||'—',role:p.role||'student',plan:p.plan||'unknown',createdAt:p.created_at,billingCustomerLinked:Boolean(p.stripe_customer_id)})),
   usageThisMonth:usage.reduce((sum,row)=>sum+Number(row.count||0),0),
   health:{authentication:'healthy',database:healthChecks[0]?'healthy':'degraded',analytics:healthChecks[1]?'healthy':'degraded',billing:process.env.STRIPE_SECRET_KEY&&process.env.STRIPE_WEBHOOK_SECRET?'healthy':'not_connected'},
   revenue:{amount:amount(paid)/100,monthAmount:amount(monthly)/100,currency:'INR',status:'verified',paidInvoices:paid.length,monthlyPaidInvoices:monthly.length,note:'Revenue totals include verified paid Stripe invoices denominated in INR only. Other currencies are excluded.'},
   subscriptions:{active,trialing:subs.filter(s=>s.status==='trialing').length,canceled:subs.filter(s=>s.status==='canceled').length,pastDue:subs.filter(s=>s.status==='past_due').length,total:subs.length,items:subs.slice(0,100)},
   payments:payments.slice(0,100).map(p=>({id:p.stripe_invoice_id,userId:p.user_id,amount:Number(p.amount_paid||0)/100,currency:p.currency,status:p.status,paidAt:p.paid_at||null})),
   billingNote:'Subscription state is synchronized from signed Stripe webhook events. Revenue counts only paid invoices received through verified webhooks.'
  };
  return res.status(200).json(result);
 }catch(error){return res.status(500).json({error:error.message||'Could not load admin control center'});}
}
