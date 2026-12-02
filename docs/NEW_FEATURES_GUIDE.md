# What is new, and how to use it

## 1. Run the new database file (once)
Supabase, SQL Editor, New query. Paste all of `supabase/migrations/010_quiz_v2_comments_homework.sql` and press Run. It is safe to run twice.
Also turn **Confirm email OFF**: Authentication, Sign In / Providers, Email, Confirm email OFF, Save.

## 2. Student navigation
- **Home mode** bottom bar: Home, My batch, Quiz, AI Tutor, Profile.
  - Home: a "Something big is coming" teaser card, live class alert, continue learning, leaderboard, due soon, and **Explore other courses** at the bottom.
  - My batch: opens the student's own batch directly (no list of batches). A student with two batches gets a small switcher at the top.
  - Quiz: live and upcoming quizzes, leaderboard, results.
  - Profile: profile card, shortcuts to Live lectures, Recorded lectures, Saved lectures, Quizzes, Assignments, Homework, Weekly questions, Notes, then Edit profile, Purchase history, Announcements, Ask a doubt (or Fees for classroom students), Phone login, Dark mode, Log out.
- **Batch mode** bottom bar (after My batch): Home, Lectures, Practice, Quizzes, AI Tutor.
  - Lectures: Live now (or Upcoming), Missed lectures, Recorded lectures, Saved lectures.
  - Lecture page: video on top, title, subject tag, date, then Discussion (comments, replies, Reply, Delete, Hide replies, Teacher/Admin badges). Full screen turns the phone to landscape.
  - Practice: Practice Questions, Assignments, Weekly Questions, Homework, Notes & Material, each a banner card.
  - Quizzes: live and upcoming quizzes, leaderboard, results.
- The AI Tutor opens its own page with the same menu. It remembers which menu you came from.

## 3. Add lectures, homework and weekly questions (Admin or Teacher)
- **Add lecture**: choose batch, title, optional subject (shown as the tag), paste a YouTube link (plays inside the page) or any https link, optional description. **Upload video** also has a Subject box.
- **Assignments & homework**: pick the Type (Assignment, Homework, Weekly questions, Practice questions). Each type fills its own card in the student's Practice tab. Optional link to the questions.

## 4. Create a quiz (Admin or Teacher, Quizzes)
1. **Quiz details**: batch, title, time in minutes, marks for a right answer, marks taken off for a wrong answer (0 = no negative marking, 0.25 is common), optional open and close time, optional instructions (one per line).
2. **Questions**, either way (you can mix):
   - *Type questions*: question, options A to D, correct option, explanation (optional), topic (optional), and an optional Hindi version. Press Add question. Use Edit on the list to change one.
   - *Upload Excel / CSV*: press **Sample Excel file**, fill it, upload it. Columns:
     A Question, B Option A, C Option B, D Option C, E Option D, F Correct option (A, B, C or D), G Explanation.
     Optional: H Question in Hindi, I to L Hindi options A to D, M Topic. A heading row is fine. Up to 500 questions. Rows with a problem are listed with the row number and skipped; the good rows are still added.
3. **Review and create**: you see the question count (taken from what you added), total marks and time. Press **Continue and create quiz**. Students of that batch see it straight away.
Under **Your quizzes** you can delete a quiz (this also removes the results).

Students get: a start screen with the rules, the exam page (logo and quiz name on top, timer, question count, language switch English / Hindi when Hindi was added, +marks / -marks chip, question palette with Not Visited / Visited / Attempted, Submit Quiz), automatic submit when time ends, and a result page with score, rank, accuracy, topic breakdown and every answer with its explanation.

## 5. Sign up and log in
- Create account and Log in show a spinner on the button and go straight to the dashboard. No email step (once Confirm email is OFF).
- If a visitor presses Join now while signed out, they log in or create an account first, then continue to Checkout, then land on the Student Home after joining or paying.
