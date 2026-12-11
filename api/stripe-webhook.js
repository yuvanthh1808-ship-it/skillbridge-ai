import crypto from 'node:crypto';
import { SB, sbh, rest } from './_lib.js';
export const config = { api: { bodyParser: false } };
const raw = req => new Promise((resolve, reject) => {
  const chunks=[]; req.on('data',d=>chunks.push(d)); req.on('end',()=>resolve(Buffer.concat(chunks))); req.on('error',reject);
});
async function stripeGet(path){
  const r=await fetch('https://api.stripe.com/v1/'+path,{headers:{Authorization:'Bearer '+process.env.STRIPE_SECRET_KEY}});
  const data=await r.json(); if(!r.ok) throw new Error(data.error?.message||'Stripe lookup failed'); return data;
}
async function profileByCustomer(customer){
  const rows=await rest('profiles?stripe_customer_id=eq.'+encodeURIComponent(customer)+'&select=id,stripe_customer_id');
  return rows?.[0]||null;
}
async function syncSubscription(sub, userId){
  if(!sub?.id||!userId) return;
  const item=sub.items?.data?.[0], price=item?.price||{};
  const patch={
    stripe_subscription_id:sub.id,user_id:userId,stripe_customer_id:sub.customer,
    status:sub.status,price_id:price.id||null,currency:price.currency||null,
    unit_amount:price.unit_amount??null,interval:price.recurring?.interval||null,
    current_period_start:sub.current_period_start?new Date(sub.current_period_start*1000).toISOString():null,
    current_period_end:sub.current_period_end?new Date(sub.current_period_end*1000).toISOString():null,
    cancel_at_period_end:Boolean(sub.cancel_at_period_end),
    canceled_at:sub.canceled_at?new Date(sub.canceled_at*1000).toISOString():null,
    updated_at:new Date().toISOString()
  };
  await rest('stripe_subscriptions?on_conflict=stripe_subscription_id',{method:'POST',headers:{...sbh,Prefer:'resolution=merge-duplicates'},body:JSON.stringify(patch)});
  const active=['active','trialing'].includes(sub.status);
  await rest('profiles?id=eq.'+encodeURIComponent(userId),{method:'PATCH',body:JSON.stringify({plan:active?'premium':'free',stripe_customer_id:sub.customer})});
}
export default async function handler(req,res){
  if(req.method!=='POST') return res.status(405).end();
  if(!process.env.STRIPE_WEBHOOK_SECRET||!process.env.STRIPE_SECRET_KEY) return res.status(503).json({error:'Billing webhook is not configured'});
  try{
    const body=await raw(req);
    const parts=(req.headers['stripe-signature']||'').split(',');
    const timestamp=parts.find(x=>x.startsWith('t='))?.slice(2);
    const signatures=parts.filter(x=>x.startsWith('v1=')).map(x=>x.slice(3));
    const expected=crypto.createHmac('sha256',process.env.STRIPE_WEBHOOK_SECRET).update(timestamp+'.').update(body).digest('hex');
    const valid=timestamp&&Math.abs(Date.now()/1000-Number(timestamp))<=300&&signatures.some(sig=>sig.length===expected.length&&crypto.timingSafeEqual(Buffer.from(sig),Buffer.from(expected)));
    if(!valid) return res.status(400).json({error:'Invalid webhook signature'});
    const ev=JSON.parse(body), obj=ev.data?.object||{};
    const seen=await rest('stripe_webhook_events?stripe_event_id=eq.'+encodeURIComponent(ev.id)+'&select=stripe_event_id');
    if(seen?.length) return res.status(200).json({received:true,duplicate:true});
    if(ev.type==='checkout.session.completed'){
      const userId=obj.client_reference_id, customer=obj.customer;
      if(userId&&customer){
        await rest('profiles?id=eq.'+encodeURIComponent(userId),{method:'PATCH',body:JSON.stringify({stripe_customer_id:customer})});
        if(obj.subscription){const sub=await stripeGet('subscriptions/'+encodeURIComponent(obj.subscription));await syncSubscription(sub,userId);}
      }
    } else if(ev.type?.startsWith('customer.subscription.')){
      const profile=await profileByCustomer(obj.customer);
      if(profile) await syncSubscription(obj,profile.id);
    } else if(ev.type==='invoice.paid'||ev.type==='invoice.payment_succeeded'||ev.type==='invoice.payment_failed'){
      const customer=obj.customer, profile=await profileByCustomer(customer);
      if(profile&&obj.id){
        const paid=ev.type!=='invoice.payment_failed'&&Number(obj.amount_paid||0)>0;
        await rest('stripe_payments?on_conflict=stripe_invoice_id',{method:'POST',headers:{Prefer:'resolution=merge-duplicates'},body:JSON.stringify({
          stripe_invoice_id:obj.id,user_id:profile.id,stripe_customer_id:customer,
          stripe_subscription_id:obj.subscription||null,amount_paid:paid?Number(obj.amount_paid):0,
          currency:obj.currency||'inr',status:paid?'paid':'failed',
          paid_at:paid&&obj.status_transitions?.paid_at?new Date(obj.status_transitions.paid_at*1000).toISOString():null
        })});
      }
    }
    await rest('stripe_webhook_events',{method:'POST',body:JSON.stringify({stripe_event_id:ev.id,event_type:ev.type})});
    return res.status(200).json({received:true});
  }catch(e){return res.status(500).json({error:'Webhook processing failed'});}
}
