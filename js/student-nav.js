// The student navigation, defined once. Used by the dashboard (student-app.js) and the AI Tutor page (ai-shell.js).
//
// Two modes:
//   home  -> Home, My batch, Quiz, AI Tutor, Profile
//   batch -> Home, Lectures, Practice, Quizzes, AI Tutor        (after the student opens "My batch")
// Each item is [route, label, icon]. A route is the part after "#" in student/dashboard.html, except "ai",
// which is the separate AI Tutor page.
export const HOME_NAV = [['home', 'Home', 'home'], ['mybatch', 'My batch', 'book'], ['quizzes', 'Quiz', 'list'], ['ai', 'AI Tutor', 'spark'], ['profile', 'Profile', 'user']];
export const batchNav = id => [['home', 'Home', 'home'], [`batch/${id}/lectures`, 'Lectures', 'play'], [`batch/${id}/practice`, 'Practice', 'pencil'], [`batch/${id}/quizzes`, 'Quizzes', 'list'], ['ai', 'AI Tutor', 'spark']];

export const AI_PAGE = { fromPortal: '../ai-tutor.html', fromRoot: 'ai-tutor.html' };
export const PORTAL_PAGE = { fromRoot: 'student/dashboard.html' };

// Remembered across the AI Tutor page and refreshes, so the bottom bar does not jump back to the home menu.
const KEY = 'ub-student-mode';
export function readMode() { try { return JSON.parse(sessionStorage.getItem(KEY)) || { mode: 'home' }; } catch (e) { return { mode: 'home' }; } }
export function saveMode(m) { try { sessionStorage.setItem(KEY, JSON.stringify(m)); } catch (e) {} }
export const navFor = m => (m?.mode === 'batch' && m.batch ? batchNav(m.batch) : HOME_NAV);
