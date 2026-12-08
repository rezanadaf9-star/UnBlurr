# Portal redesign: setup guide

Everything here is plain HTML, CSS and JavaScript on GitHub Pages and Supabase. There is no build step.

## 1. Turn off email confirmation (needed for instant sign-up)
Supabase > Authentication > Providers > Email > switch **Confirm email** off > Save.
With it on, Supabase gives a new account no session, so the "go straight to the dashboard" flow cannot work. Code cannot override this setting.

## 2. Run the two new migrations, in order
Supabase > SQL Editor > paste and run `supabase/migrations/008_portal_features.sql`, then `supabase/migrations/009_live_quiz_attendance.sql`. Both are safe to run twice.
It adds seat limits and offer dates on batches, test marks, attendance, live classes, quizzes, and the leaderboard and seat functions.
The leaderboard on the student Home stays hidden until test marks exist.

## 3. Upload the files
Replace the repo contents with this folder (keep your own values in `js/config/supabase.js`), commit and push. GitHub Pages updates in about a minute.

## 4. Check it works
1. `register.html`: the eye icon shows and hides the password. Create an account in Online mode. You open `student/dashboard.html` straight away.
2. Create one in Offline mode. You see "Enquiry received. Our team will contact you for the other details", then the dashboard. The enquiry appears in Admin > Contact messages.
3. Log out, then log in from `login.html`. The button reads "Logging in..." and you land on the portal for your role.
4. Make yourself admin (Supabase > Table editor > profiles > role = admin) and open `admin/dashboard.html`.

## What changed
- Sign-up and login: eye icon on every password field, no email-verification wording, instant redirect, offline enquiry message.
- Design system: `css/components.css` (buttons, cards, stats, pills, progress ring, tabs, table, empty state, skeleton) and `css/portal.css` (page shells).
- Student portal: top navigation (Home, My batches, Practice, Doubts), avatar menu (Profile, Purchase history, Phone login, Log out) and a phone tab bar. Home shows continue learning, stats, a progress ring per batch, due soon, leaderboard, announcements and explore batches. Each batch opens a workspace with Lectures (player and list), Notes, Assignments, Doubts and Leaderboard.
- Offline students get Home, Batches, Practice and Fees.
- Admin: grouped sidebar, KPI overview with a 30-day enrolment line, "Coming later" removed.
- Batch card (public pages and portal): image, one-line name, price with a diagonally struck original price and discount, one 48px button. The seat badge shows only when a batch has a seat limit and `show_seats_left` is on.

## Live classes, recorded, saved, quizzes and automatic attendance
Open any batch to find these tabs: Live classes, Recorded, Saved, Notes, Quizzes, Assignments, Doubts, Attendance, Leaderboard.
- **Live classes**: teachers or admins add a class under Live classes (batch, time, length, link). Students can join from 10 minutes before the start. A YouTube embed link (`https://www.youtube.com/embed/...`) plays inside the portal. Any other link, such as Zoom or Meet, opens in a new tab.
- **Automatic attendance**: the server records the join time from its own clock, and the portal adds time spent in the class every 30 seconds. Present means at least 60% of the class and joined within 10 minutes of the start. Late means 60% or more but joined later. Left early means 20 to 60%. Missed means under 20% or never joined. Recorded lectures count watched minutes only while the video is playing.
- **Login tracking**: each portal visit logs a login at most once every 30 minutes. Last login and days active show in reports.
- **Recorded and Saved**: recorded lectures have "Save for later", and the Saved tab keeps them together. Videos stay stream-only on purpose, so paid lectures cannot be copied; "saved" means bookmarked, not a file download.
- **Quizzes**: teachers add them under Quizzes, one question per line (Question | A | B | C | D | correct letter | marks | topic). Students get a timer, a question palette and automatic scoring on the server, so correct answers are never sent to the browser before submitting. The result shows the score, a topic breakdown and a review. Quiz marks also count toward the leaderboard.
- **Reports**: Admin and teachers see Attendance (live attendance, minutes watched this week, last login, quiz average per student). Parents see the same for their children under Progress.

Limit to know about: for Zoom or Meet links, time is counted while the UnBlurr class page stays open, not inside the other tab.

## Not done yet
Goodies store, pop-ups and carousel, admin tables with side drawers, a screen to correct attendance by hand. Teacher and parent portals use the new shell and navigation, but their data is still shown as styled lists. Seat limit and offer end date are columns on `batches`; set them in the Supabase Table editor until a form field is added.

## AI Tutor and Quiz (added)
- `ai-tutor.html` (root) is the AI Tutor page. It uses the same header, nav and theme as the student portal; only the chat window and the Written / Chat / Voice switcher are in the body. Files: `css/ai-tutor.css`, `js/ai-tutor.js` (chat + demo answers + MathJax), `js/ai-shell.js` (header, nav, sign-in check).
- The nav links for the student portal live in `js/student-nav.js`, so the portal and the AI Tutor page always match.
- On phones the page is pinned to the visible screen (`visualViewport`), so the keyboard pushes the input up instead of covering it.
- Quizzes: `js/student-quiz.js` + `css/quiz.css` (start screen, timed exam, palette, mark for review, result with topic breakdown). Teachers still create quizzes in the admin panel; nothing in the database changed.
- The Myelin logo is `assets/images/myelin-ai.svg`. Replace it with your own file of the same name to change it.

## Premium redesign (css/premium.css)
- One file, `css/premium.css`, is loaded last on every page and holds the whole premium look. Brand colours are unchanged (cyan `#01D3D4`, navy `#061226`).
- Logo size: `.site-header .brand img` and `.p-head .brand img` in section 1. Round header controls (theme toggle and avatar) share `--ctl`.
- Admin sidebar, cards, stats, tabs and tables: sections 3 to 5. Quiz builder: sections 6 and 10. Student quiz and exam: section 7.
- Quiz sheet columns: A question, B to E options A to D, F correct option, G explanation. Optional H to L Hindi, M topic.

## Round 3 additions
- AI Tutor is a full-window app (css/ai-app.css). It is always dark. Scroll pausing is in js/ai-tutor.js (`myelinAutoFollow`).
- Dropdowns: js/ui/select.js upgrades every select in the portals. Add `data-native` to a select to keep the browser one.
- Practice sets: js/practice-parse.js reads .docx, js/practice-builder.js is the admin screen, js/student-practice.js is the student screen. Needs migration 012.
- Podium: `.podium .p1/.p2/.p3` in css/premium.css (gold, silver, bronze).
