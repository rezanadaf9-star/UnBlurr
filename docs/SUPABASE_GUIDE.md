# UNBLURR: Supabase Setup Guide

Supabase is the backend: it stores your data, handles logins and keeps files. Do these steps in order.

## 1. Create the project
1. Go to supabase.com and sign up. Click New project.
2. Give it a name, set a strong database password (save it in a password manager), pick the region closest to your students, click Create.
3. Wait until the dashboard finishes loading.

## 2. Connect the website to Supabase
1. In Supabase open Project Settings, then API.
2. Copy the Project URL and the anon / publishable key.
3. In VS Code open `js/config/supabase.js` and paste them in place of PASTE_YOUR_PROJECT_URL and PASTE_YOUR_PUBLISHABLE_KEY.
4. Never paste the service_role key anywhere in the project.

## 3. Create or update the database (run migrations in order, one at a time)
1. Open SQL Editor, then New query.
2. Open `supabase/migrations/001_core.sql`, copy everything, paste, click Run. Wait for Success.
3. Repeat with `002_portals.sql`, then `003_checkout.sql`, then `004_roles.sql` (run it alone as its own query), then `005_offline.sql`, then `006_educators.sql`, then `007_video_and_progress.sql`. Optionally run `supabase/seed.sql` for the demo XYZ Batch.
8. Run `008_portal_features.sql`, `009_live_quiz_attendance.sql`, and `010_quiz_attendance_corrections.sql` in order, each in its own SQL Editor query. If 001–007 were already deployed, run only 008–010; do not rerun the earlier migrations without a deliberate recovery plan.
9. Check Table Editor and Storage for the expected tables and buckets. Do not assume migrations or storage policies are live until you verify them in the dashboard.

## 4. Sign-in settings
1. Authentication, then Providers: keep Email on.
2. Authentication, then URL Configuration: set Site URL to http://127.0.0.1:5500 while testing. Add http://127.0.0.1:5500/** under Redirect URLs.
3. After you deploy, add your live address (for example https://yourname.vercel.app/**) and change Site URL to it.

## 5. Make yourself the Super Admin
1. Run the website with Live Server, register with your own email and phone. You land on your dashboard straight away, because email confirmation is switched off (see docs/PORTAL_REDESIGN_GUIDE.md, step 1).
2. In SQL Editor run this, with your own email:
   update public.profiles set role = 'admin' where email = 'you@example.com';
3. Log out and log in again. You will land on the Admin panel.

## 6. Set things up in the Admin panel (what to fill, and where)
- Courses: add Class 10 and Class 12 courses (title, slug like class-10-maths, class).
- Batches: pick the course, name, slug, short description, prices, dates and status.
  - Banner image: use 16:9 (for example 1280 x 720), JPG, PNG or WebP, under 2 MB. It is shown like a YouTube thumbnail.
  - Set Current price to 0 for your free demo batch and set Status to Published. It then appears on the Courses and Class pages with a Join now button.
- Users: change someone's role to teacher. Assign teacher: link that teacher to a batch.
- Teacher portal (log in as the teacher): Add lecture by pasting an https video link (YouTube unlisted or Drive). This is the demo lecture students will see.
- Upload a video yourself (Admin or Teacher, menu Upload video): choose the batch, type a title, pick an MP4 (a 3 to 5 minute demo works well) and press Save. It is stored privately and only students enrolled in that batch can play it, under Lectures. The free Supabase plan allows files up to 50 MB: if your video is bigger, compress it first (the free app HandBrake can shrink a video to 720p). To remove a lecture, press Delete beside it.
- Staff portals (Admin and Teacher) open in dark mode by default; the sun/moon button switches and remembers your choice.
- Payment settings: fill Account name, UPI ID and the https link of your QR code image. Students see these on the checkout page.
- Enrol student: type a student's email and a batch to activate them (also use this to activate someone who reserved a seat and paid).
- Leads: every student who registered, with name, phone, email and class. Click a row to open the details, then Call or Email.
- Contact messages: everyone who used the Contact form, with their phone number.
- Educator applications: teachers who applied on the Educators page. Open a row to see everything, press Call or Email, and set the status (new, contacted, shortlisted, rejected).
- Classroom admissions: every UnBlurr Classroom registration with all details and the student and parent IDs that were generated.

## 7. How a student joins (test it yourself)
1. Open Courses, click Join now on your demo batch.
2. If not logged in you are sent to Login, then back to Checkout.
3. Checkout shows your UPI QR and ID. For a Rs 0 batch click Continue with Rs 0: they are enrolled with no payment.
4. They land in the Student portal: Home, My batches, Lectures, Notes, Announcements, Doubts.
5. For a paid batch, Book now, pay within 24h reserves a seat for 24 hours (My batches shows the deadline). Activate them with Enrol student after payment.

## 8. Login options: password, email code, phone SMS code
Always open the site with Live Server. Double-clicking the HTML files blocks the login scripts.
- Email + password works straight away.
- Email code ("Forgot password? Log in with a code"): in Supabase open Authentication, Email Templates, Magic Link and make the message contain {{ .Token }} (for example: Your UnBlurr code is {{ .Token }}). Supabase's built-in email sender allows only a few emails per hour, so before launch add your own mail service under Authentication, SMTP Settings.
- Phone SMS code: open Authentication, Providers, Phone, switch it on and pick an SMS provider (Twilio, MessageBird, Vonage or TextLocal). Paste that provider's keys inside Supabase only, never in the website. SMS costs money, and in India your provider may require DLT registration, so ask them.
- A phone number can log in only after it is verified. Log in once with email, open the Student portal, choose Phone login, type the mobile number, press Save to get a code, type the code and press Save again.

## 9. Common problems
- "Supabase is not set up yet": the two values in js/config/supabase.js are still placeholders.
- Invalid login credentials: wrong password, or email not verified.
- Admin panel sends you to the home page: the role SQL in step 5 has not run, or log in again.
- new row violates row-level security: you are not an admin, or that action is not allowed for your role.
- Banner not showing: check the file is JPG/PNG/WebP and under 2 MB, and the batch is Published.

## 10. Launch verification
This project includes payment Edge Function source files, quiz/attendance migrations, and live-class related code, but source code alone does not confirm live deployment or successful testing. Deploy Edge Functions, configure secrets and storage policies, and test authentication, enrolment, payment/webhook handling, role permissions, quizzes, attendance, and file access before real students use the site. The AI Tutor interface is currently demo-only unless its protected backend integration is separately implemented.
