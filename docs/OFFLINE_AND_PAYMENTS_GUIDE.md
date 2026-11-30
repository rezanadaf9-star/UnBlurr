# UNBLURR: Classroom Admissions, Payments and Messages Guide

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
