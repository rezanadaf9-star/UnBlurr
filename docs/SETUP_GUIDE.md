# UNBLURR Complete Setup Guide

This one guide takes you from the project folder to a live website with logins, an admin panel, student, teacher and parent portals, UnBlurr Classroom admissions, fee instalments, online payments and WhatsApp/SMS messages.

## What is in the project folder
- index.html and the other .html files in the main folder: the public website, login, registration and checkout.
- offline-register.html: the UnBlurr Classroom admission page for reception iPads and computers.
- student, teacher, parent and admin folders: the four portals.
- css and js folders: styles and scripts. js/config/supabase.js is the only file you must edit.
- supabase/migrations: the database setup files 001 to 005, run in order. supabase/functions: three server functions. supabase/seed.sql: optional demo batch.
- docs: these guides.

## The order of work
1. Part A, steps 1 to 4: install tools and put the code on GitHub.
2. Part B: create the Supabase project, run the SQL files, connect the site, make yourself admin.
3. Part A, step 5: publish on Vercel and fix the Supabase address settings.
4. Part C: fees, kiosk devices, server functions, WhatsApp, SMS and Razorpay.
5. The go-live checklist at the end.

## Always test through Live Server
Open the folder in VS Code and use Live Server. Double-clicking the HTML files blocks the login, batch and portal scripts, so you would see a "Preview mode" bar and nothing would load.

# Part A: GitHub and Vercel (code and publishing)

GitHub keeps your code safe and tracks every change. Vercel then publishes it as a website.

## 1. Install the tools
1. Install Visual Studio Code (code.visualstudio.com) and the Live Server extension.
2. Install Git (git-scm.com). Check it: open the VS Code terminal (Terminal, New Terminal) and run: git --version

## 2. Create the GitHub repository
1. Sign up at github.com.
2. Click New repository. Name it unblurr. Choose Private. Do not tick any box that adds a README. Click Create repository.

## 3. Upload your project (run each line in the VS Code terminal, inside the UNBLURR folder)
- git init : start tracking the folder.
- git add . : choose every file for the first save.
- git commit -m "First version" : save a snapshot.
- git branch -M main : name the main branch.
- git remote add origin https://github.com/YOUR-NAME/unblurr.git : link to your repository (copy this line from GitHub).
- git push -u origin main : upload.

Before you push, check js/config/supabase.js only contains the URL and the publishable key.

## 4. Save later changes
1. git add .
2. git commit -m "Describe what you changed"
3. git push

## 5. Publish with Vercel
1. Sign up at vercel.com using your GitHub account.
2. Click Add New, then Project. Import the unblurr repository.
3. Framework Preset: Other. Leave Build Command and Output Directory empty. Click Deploy.
4. Open the live link. In Supabase, Authentication, URL Configuration: set Site URL to this link and add the link followed by /** to Redirect URLs.
5. Custom domain: Vercel project, Settings, Domains, add your domain and follow the DNS steps shown.
6. Open robots.txt and sitemap.xml and replace YOUR-DOMAIN with your real domain, then push again.

## 6. Updates, previews, rollback
- Every git push to main updates the live site automatically.
- Pushing to another branch gives a private preview link to test first.
- To undo a bad update: Vercel, Deployments, choose an older one, then Promote to Production.

## 7. Keep it safe
Never put the database password or the service_role key in the project. Keep the repository private. Back up by pushing often.

# Part B: Supabase (database, logins, files)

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

## 3. Create the database (run the files in this order, once each)
1. Open SQL Editor, then New query.
2. Open `supabase/migrations/001_core.sql`, copy everything, paste, click Run. Wait for Success.
3. Repeat with `002_portals.sql`, then `003_checkout.sql`, then `004_roles.sql` (run it alone as its own query), then `005_offline.sql`, then `006_educators.sql`, then `007_video_and_progress.sql`, `008_portal_features.sql`, `009_live_quiz_attendance.sql` and finally `010_quiz_v2_comments_homework.sql` (new: negative marking, Excel quiz upload, lecture comments, homework types). Optionally run `supabase/seed.sql` for the demo XYZ Batch.
4. Check Table Editor: you should see profiles, courses, batches, enrolments, contact_messages, batch_teachers, lessons, materials, announcements, doubts, site_settings.
5. Check Storage: a bucket named course-banners should exist.

## 4. Sign-in settings
1. **Turn OFF email confirmation (needed for instant sign-up).** Supabase dashboard, Authentication, then **Sign In / Providers** (older dashboards: Providers), click **Email**, switch **Confirm email** OFF, then **Save**. Keep the Email provider itself ON. This is the only place it is set. With it off, "Create account" signs the student in immediately and the spinner button sends them straight to the dashboard. With it on, Supabase waits for a link in the inbox, which is why sign-up felt stuck.
   - Also check Authentication, then **Attack Protection**: leave "Require email verification for password change" and any "secure email change" extras at their defaults; they do not block sign-in.
   - Tip while testing: Authentication, then Rate Limits, lets you raise the sign-up limit if you create many test accounts.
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
4. They land on the Student Home. The bottom bar (phone) or top bar (computer) shows Home, My batch, Quiz, AI Tutor, Profile. Tapping My batch opens their batch directly, and the bar changes to Home, Lectures, Practice, Quizzes, AI Tutor.
5. For a paid batch, Book now, pay within 24h reserves a seat for 24 hours (My batches shows the deadline). Activate them with Enrol student after payment.

## 8. Login options: password, email code, phone SMS code
Always open the site with Live Server. Double-clicking the HTML files blocks the login scripts.
- Email + password works straight away.
- Email code ("Forgot password? Log in with a code"): in Supabase open Authentication, Email Templates, Magic Link and make the message contain {{ .Token }} (for example: Your UnBlurr code is {{ .Token }}). Supabase's built-in email sender allows only a few emails per hour, so before launch add your own mail service under Authentication, SMTP Settings.
- Phone SMS code: open Authentication, Providers, Phone, switch it on and pick an SMS provider (Twilio, MessageBird, Vonage or TextLocal). Paste that provider's keys inside Supabase only, never in the website. SMS costs money, and in India your provider may require DLT registration, so ask them.
- A phone number can log in only after it is verified. Log in once with email, open the Student portal, choose Phone login, type the mobile number, press Save to get a code, type the code and press Save again.

## 9. Common problems
- "Supabase is not set up yet": the two values in js/config/supabase.js are still placeholders.
- Invalid login credentials: wrong password, or **Confirm email is still ON** (step 4 above). Turn it off and create a new test account.
- Quiz page says a function does not exist: run `010_quiz_v2_comments_homework.sql` (step 3).
- Admin panel sends you to the home page: the role SQL in step 5 has not run, or log in again.
- new row violates row-level security: you are not an admin, or that action is not allowed for your role.
- Banner not showing: check the file is JPG/PNG/WebP and under 2 MB, and the batch is Published.

## 10. Not available yet
Real online payments (card or UPI gateway), tests and assignments, live classes, the website editor. These need extra setup and are planned next.

# Part C: Classroom admissions, payments and messages

This guide covers UnBlurr Classroom (offline) admissions, parent logins, fee plans, Razorpay payments, and WhatsApp/SMS delivery. Do the Supabase Guide first.

## 1. Add the database changes
1. SQL Editor, new query: paste and run `supabase/migrations/004_roles.sql` (it must run alone).
2. New query: run `005_offline.sql`, then another new query for `006_educators.sql`.
3. Optional demo data: run `supabase/seed.sql`. It adds XYZ Batch (Coming soon, join for a demo, Rs 0) with sample lecture, practice, quiz and assignment rows. The links in them are placeholders: replace them from the Teacher portal or Table Editor.

## 2. Set fees and the kiosk key (Admin panel)
1. Log in as admin, open Fee settings.
2. Classroom fee: 25000. Discounts (percent): paying once 10, 3 instalments 6, 4 instalments 3, 5 instalments 0. Change them any time.
3. Kiosk key: type a long secret phrase, for example three random words and a number. Save. Only devices holding this key can submit admissions.
4. Create the offline batch: Batches, Mode = Offline (UnBlurr Classroom), Status = Published. Leave Current price empty or 0 to use the Classroom fee, or enter a price to override it for that batch.

## 3. Deploy the server functions (one time)
Server functions hold secret keys, so they run on Supabase and not in the website. You need Node.js from nodejs.org. In the VS Code terminal inside the UNBLURR folder run these, one at a time:
1. npx supabase login
2. npx supabase link --project-ref YOUR_PROJECT_REF   (the reference is in your Supabase project URL)
3. npx supabase functions deploy register-offline
4. npx supabase functions deploy create-order
5. npx supabase functions deploy razorpay-webhook --no-verify-jwt

Secrets are set with: npx supabase secrets set NAME=value
- SITE_URL = your live website address, for example https://yourname.vercel.app

## 4. WhatsApp delivery (Meta WhatsApp Cloud API)
1. Create a Meta Business account and add the WhatsApp product at developers.facebook.com.
2. Create a message template (category Utility), for example: "Welcome to UnBlurr Classroom. Student ID {{1}}, password {{2}}. Parent ID {{3}}, password {{4}}. Log in at {{5}}". Meta must approve it.
3. Set these secrets: WHATSAPP_TOKEN (permanent access token), WHATSAPP_PHONE_ID (the phone number ID), WHATSAPP_TEMPLATE (the template name), WHATSAPP_LANG (for example en).

## 5. SMS delivery
The ready-made code uses Twilio. Set: TWILIO_SID, TWILIO_TOKEN, TWILIO_FROM (your Twilio number). In India, many providers need DLT registration of your sender and message template. If you prefer an Indian provider such as MSG91 or Fast2SMS, only the `sms` function inside `supabase/functions/register-offline/index.ts` needs changing.
If neither WhatsApp nor SMS is configured, the kiosk shows the new passwords on screen once so staff can note them.

## 6. Razorpay payments
1. Sign up at razorpay.com and use Test mode first. Settings, API Keys: generate a key.
2. Secrets: RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET.
3. Settings, Webhooks, Add: URL https://YOUR_PROJECT_REF.supabase.co/functions/v1/razorpay-webhook, event order.paid, and a secret you invent. Set it as RAZORPAY_WEBHOOK_SECRET.
4. Test with Razorpay's test cards. Online batches (Pay now) and fee instalments (Pay online) both use this. Receipts are generated automatically.

## 7. Set up the reception iPads and computers
1. On each device open https://yourdomain/offline-register.html?k=YOUR_KIOSK_KEY once. The key is saved on that device and removed from the address bar.
2. A web page cannot lock a device by itself. Add these:
   - iPad: Settings, Accessibility, Guided Access, switch on, then triple-click the side button on the registration page. Staff exit with the Guided Access passcode.
   - Windows: start Chrome with: chrome.exe --kiosk https://yourdomain/offline-register.html
   - Mac: open -a "Google Chrome" --args --kiosk https://yourdomain/offline-register.html
3. The registration screen always uses the dark design: the classroom photo with a soft blur layer, and a dark form card. The card fits the iPad or computer screen, and the form area scrolls inside it if needed.
4. The page also blocks the Back button, asks before leaving, and resets itself after 5 minutes of no activity so one family's details never stay on screen.

## 8. How logins work
- Student mobile and email are required on the registration page. The student's mobile also receives the login messages.
- Student and parent receive IDs like UBS26-0001 and UBP26-0001 with passwords. They type the ID in the Email or ID box on the Login page.
- Online students sign up themselves on Create account (Online is selected by default) and get the online portal. Students registered as Offline get the Classroom portal with Quizzes, Assignments, Practice and Fees.
- Parents see their child, fees with Pay online and receipts, and can file complaints. A signed-in person stays signed in until they press Log out.
- Admin: Classroom admissions lists every registration with full details. Instalments lets you mark cash or UPI payments as paid.

## 9. Test checklist
1. Register a test family on the kiosk page. Check Admin, Classroom admissions.
2. Log in with the student ID, then the parent ID.
3. Pay a test instalment with Razorpay test mode and download the receipt.

## 10. Not built yet
Automatic quiz scoring, attendance, progress reports and live classes. Delivery by WhatsApp and SMS, Razorpay and the kiosk lock-down have not been tested against real accounts: test each before opening to families.

# Go-live checklist

Tick every line before announcing the website.
1. js/config/supabase.js contains only your Supabase URL and the publishable key. No secret key anywhere.
2. In robots.txt and sitemap.xml replace YOUR-DOMAIN with your real domain.
3. SQL files 001, 002, 003, 004 (alone), 005, 006 and 007 have all run without errors. Table Editor shows every table with RLS on.
4. You are admin (role SQL from Part B, step 5). Admin panel opens.
5. Supabase Authentication: Site URL and Redirect URLs use your live address. Custom SMTP is set so emails are not limited.
6. Fee settings saved (fee, discounts, kiosk key). One offline batch and at least one online batch are Published.
7. Server functions deployed and every secret set (SITE_URL, Razorpay, WhatsApp, Twilio).
8. WhatsApp template approved. Razorpay switched from Test to Live keys, webhook added with order.paid.
9. Privacy, Terms and Refund pages reviewed by a legal professional and the refund rules written.
10. Real content added: teachers, batch banners, lectures, practice, contact details, educator profiles.
11. Full test with a dummy family: kiosk admission, student login with ID, parent login with ID, instalment payment, receipt download, complaint.
12. Reception iPads and computers locked with Guided Access or Chrome kiosk mode.
13. Backups: keep GitHub private, and turn on Supabase backups on a paid plan before real student data arrives.

# What is not built yet

Automatic quiz scoring, attendance and progress reports, live classes, phone-number OTP login depends on your SMS provider, and the full website content editor. WhatsApp and SMS delivery, Razorpay and the kiosk lock-down were written but not tested against real accounts: test each one before opening to families.
