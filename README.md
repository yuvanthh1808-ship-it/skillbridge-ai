# SkillBridge AI

Static frontend (`public/`) + Vercel serverless functions (`api/`) + Supabase (auth + Postgres).

## Deploy
1. Create a Supabase project. In SQL Editor, run `supabase/schema.sql`.
1b. Then run `supabase/schema_2.sql` (billing, usage limits, internships + sample listings).
2. In Supabase Auth settings, choose whether email confirmation is required.
3. Push this folder to GitHub, import it in Vercel.
4. Add env vars from `.env.example` in Vercel (Settings → Environment Variables), then deploy.
5. Sign up, then make a college admin (SQL Editor):
   `update profiles set role='admin' where email='admin@college.edu';`
   Admins see students whose college name matches theirs (case-insensitive).

## Security notes
- The LLM key never reaches the browser; `/api/ai` requires a valid Supabase session and only accepts fixed request types.
- RLS: students read/write only their own row; role, plan and college can't be edited from the client.
- Add rate limiting (e.g. Upstash) and plan enforcement before charging customers.

## Payments (Stripe)
1. Create a Product with a monthly recurring Price; set `STRIPE_PRICE_ID`, `STRIPE_SECRET_KEY`.
2. Add a webhook endpoint `https://YOUR-DOMAIN/api/stripe-webhook` for `checkout.session.completed` and `customer.subscription.deleted`; set `STRIPE_WEBHOOK_SECRET`.
3. Enable the Customer Portal in Stripe so users can cancel from the Plan page.
4. College plan is invoiced manually: `update profiles set plan='college' where college ilike 'Your College';`

## Limits
Free: 3 AI resume analyses and 1 roadmap per month, top 5 internship matches. Paid plans: fair-use caps (see `LIMITS` in `api/ai.js`). Counts are enforced atomically in Postgres.
Admins post internships from the Internships tab; students of that college see them.
