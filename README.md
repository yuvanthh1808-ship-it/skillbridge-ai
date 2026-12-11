# SkillBridge AI

Student career platform built with a static frontend in `public/`, Vercel serverless functions in `api/`, and Supabase for authentication and data.

## Deploy

1. Create a Supabase project.
2. Run `supabase/schema.sql`, then `supabase/schema_2.sql`, then `supabase/schema_3.sql` in the Supabase SQL Editor.
3. In Supabase Auth settings, choose whether email confirmation is required. Set the Site URL and redirect URLs to your Vercel domain.
4. Import this GitHub repository into Vercel. The included `vercel.json` serves `public/` and deploys functions from `api/`.
5. In Vercel → Project → Settings → Environment Variables, add:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_KEY` (server only; never expose it in frontend code)
   - `ANTHROPIC_API_KEY` (needed for AI-generated analysis and roadmaps)
   - `CLAUDE_MODEL` (optional; defaults to `claude-sonnet-5-5`)
6. Redeploy after changing environment variables.
7. Test signup/login, resume analysis, roadmap generation, internship browsing, and both enquiry forms.

## Features

- Supabase email/password authentication and per-user profiles.
- Resume PDF text extraction and ATS-style feedback. AI feedback requires a valid Anthropic API key; a local rule-based score remains available as a fallback.
- Role-based skill gap analysis and weekly roadmap generation, with a fallback roadmap if the AI provider is unavailable.
- Internship listings and application-status tracking.
- Student plan and monthly AI usage view.
- College enquiry and Premium waitlist forms. These collect leads; they do not take payments.
- College admin cohort view and internship posting. An admin role must be assigned by a trusted project owner in Supabase.

## College admin setup

After the user has signed up, a trusted project owner can promote the appropriate account in the Supabase SQL Editor:

```sql
update public.profiles
set role = 'admin'
where email = 'admin@college.edu';
```

The admin cohort view is limited by the RLS policy to students from that admin's college.

## Plans and payments

The current release displays Free, Premium (₹60/month or ₹399/year), and College enquiry plans. Premium is a waitlist only; no payment is taken and no subscription is activated from the waitlist.

Do not advertise paid subscriptions until a supported merchant account, checkout session, webhook signature verification, subscription lifecycle handling, cancellation, and server-side feature gating have all been configured and tested. Payment-provider account ownership and eligibility requirements must be followed.

## Security

- The Anthropic key and Supabase service-role key are server-side environment variables only.
- The frontend uses only the Supabase anon key.
- Row-level security protects profiles, usage, internships, and enquiry leads.
- The server-side AI endpoint authenticates the Supabase session and applies monthly usage limits.
- Add production rate limiting and monitoring before public launch.
