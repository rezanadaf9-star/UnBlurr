# UNBLURR pre-launch and Vercel checklist

## Current file-based status
- Static HTML/CSS/JavaScript website; no framework build is required for basic Vercel hosting.
- `vercel.json` is present.
- SQL migrations 008, 009 and 010 have been replaced in this project folder by the supplied versions.
- `js/config/supabase.js` currently contains placeholders in this ZIP. Before testing/deploying, replace them with the Supabase project URL and publishable/anon key. Never use a service-role key in frontend code.
- Three Supabase Edge Function source directories are present: `create-order`, `razorpay-webhook`, `register-offline`. Their deployment, secret configuration and live tests remain to be done.
- AI Tutor interface is not a confirmed live model integration; treat it as demo-only until a protected backend is implemented and tested.

## Supabase dashboard sequence
If migrations 001–007 have already been successfully run on the target project, run only the following, separately, in SQL Editor:
1. `008_portal_features.sql`
2. `009_live_quiz_attendance.sql`
3. `010_quiz_attendance_corrections.sql`
Stop if a query errors; don't continue until it is diagnosed. Confirm tables, functions, RLS policies and Storage buckets/policies in the dashboard.

## Secrets and configuration
- Frontend: Supabase URL and publishable/anon key only.
- Supabase Edge Function secrets: configure the required Supabase and Razorpay secrets in the Supabase dashboard.
- Do not commit secrets, service-role keys, payment secrets, database passwords or private tokens. Keep GitHub repository private during initial deployment.

## Manual GitHub upload (no CLI)
1. Create a private GitHub repository.
2. Upload the contents of the `UNBLURR` folder so `index.html` is at repository root.
3. Review uploaded files and ensure no secrets or private data are present.
4. Commit.

## Vercel
1. Sign into Vercel with GitHub.
2. Import the private repository.
3. Use Framework Preset `Other`; leave build command and output directory empty for this static site.
4. Deploy and inspect the generated URL.
5. In Supabase Auth URL configuration, set the deployed site URL and add the Vercel URL as an allowed redirect.
6. Test all pages and roles, including access denied cases, and verify payment flows in test mode before production.
7. Add a custom domain in Vercel and follow the exact DNS instructions shown by Vercel.

## Production gate
Do not treat the site as ready for real students or payments until RLS/access controls, Edge Functions, payment webhooks, registration, enrolment, Storage, and portal permissions have been tested on the actual Supabase project. This checklist describes work to complete; it does not claim live tests have passed.
