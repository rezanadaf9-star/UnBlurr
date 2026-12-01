# UNBLURR
Education website and learning platform for CBSE Class 10 and 12. Plain HTML, CSS and JavaScript with Supabase (database, logins, files, server functions) and Vercel hosting.

Start here: docs/SETUP_GUIDE.md. Review docs/PRELAUNCH_AND_VERCEL_CHECKLIST.md before deployment.

- Public site: index.html, courses, class pages, about, contact, login, register, checkout
- UnBlurr Classroom admissions: offline-register.html (reception iPads and computers)
- Portals: student/, teacher/, parent/, admin/
- Database and server code: supabase/ (see supabase/README.md)
- Settings you edit: js/config/supabase.js only

## What each portal has
- Student: Home (progress, continue learning, announcements), My batches (open a batch to see its lectures, material and assignments), Lectures (play uploaded videos, mark as completed), Notes, Practice, Quizzes, Assignments, Announcements, Doubts, Purchase history, Profile and password, Phone login. Classroom (offline) students get Home, Quizzes, Assignments, Practice, Fees, Announcements and Profile.
- Teacher (dark by default): My batches, My students, Upload video, Add lecture, Add notes, Assignments, Announce, Doubts, Profile.
- Admin (dark by default): Overview, Courses, Batches (change status), Upload video, Users, Enrol student, Assign teacher, Announcements, Contact messages, Payments, Leads, Educator applications, Payment settings, Classroom admissions, Fee settings, Instalments.
- Parent: My child, Progress, Fees and receipts, Complaints.
- Quiz, attendance, live-class and study tracking features depend on the corresponding Supabase migrations and backend configuration being deployed and tested.

## Formatting
The code is formatted the way VS Code formats it (2-space indent, 120-column HTML). `.vscode/settings.json` turns on format-on-save, so your edits stay tidy. To format a whole file by hand press Shift+Alt+F (Windows) or Shift+Option+F (Mac).
