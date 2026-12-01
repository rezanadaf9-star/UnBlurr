// One place that decides which links the student portal and the AI Tutor page show,
// so both pages always have the same navigation.
export const STUDENT_LABELS = { home: 'Home', batches: 'My batches', practice: 'Practice', doubts: 'Doubts', fees: 'Fees', ai: 'AI Tutor', profile: 'Profile', history: 'Purchase history', news: 'Announcements', account: 'Phone login' };
export const studentNav = offline => (offline ? ['home', 'batches', 'practice', 'fees', 'ai'] : ['home', 'batches', 'practice', 'doubts', 'ai']);
export const studentMenu = offline => (offline ? ['news', 'profile', 'account'] : ['profile', 'history', 'news', 'account']);
export const STUDENT_TABS = [['home', 'Home', 'home'], ['batches', 'Batches', 'book'], ['practice', 'Practice', 'pencil'], ['ai', 'AI Tutor', 'spark'], ['profile', 'Profile', 'user']];
// The AI Tutor is its own page. Everything else lives inside student/dashboard.html.
export const AI_TUTOR_URL = { fromPortal: '../ai-tutor.html', fromRoot: 'ai-tutor.html' };
