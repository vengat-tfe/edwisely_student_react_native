// Help Center data — FAQs (still local sample content) + the feature-guide index.
// A doc with a `guide` key opens that guide's content (guides/registry); a doc
// without one (no content yet) renders as a disabled "SOON" row.
// Tickets are real (Freshdesk): see hooks/useTickets.ts + services/.
import type { HelpDoc, HelpFaq } from '../types';

export const HELP_FAQS: HelpFaq[] = [
  {
    q: 'How do I download my resume?',
    a: 'Open your Profile, tap Build résumé, pick a template, select the sections to include, then Download.',
  },
  {
    q: 'Why is my uploaded document still "Awaiting approval"?',
    a: 'Documents you upload are reviewed by the institution before being marked Verified. This usually takes 1–2 working days.',
  },
  {
    q: 'How is my attendance percentage calculated?',
    a: 'It is the number of classes you attended divided by total classes held, across all enrolled courses for the term.',
  },
  {
    q: 'Can I change my guardian or parent details?',
    a: 'Yes — edit them in Profile. Changes go through an approval step before they take effect.',
  },
  {
    q: 'How do streaks work in Challenges?',
    a: 'Solving at least one daily challenge each day keeps your streak alive. Missing a day resets it.',
  },
  {
    q: 'How do I request a new discussion channel?',
    a: 'In Discussions, open My requests, tap Request a new channel, add members and a reason, and submit for approval.',
  },
];

// Mirrors the web Help Center "Feature documentation" index — same five
// categories, same tile order, titles and icons — but lists ONLY the guides
// shipped in the feature-guides pack (the student* content files). The web's
// extra tiles (Live classes & recordings, Knowledge bytes, Coding tests,
// Subjective assignments, Grades) have no student* content here yet — add them
// back (with a `guide` key) when the updated pack ships them.
export const HELP_DOCS: HelpDoc[] = [
  // ── Getting around ──────────────────────────────────────────────
  {
    title: 'Home',
    desc: 'Progress cards, daily schedule and shortcuts.',
    icon: 'home',
    cat: 'Getting around',
    guide: 'student-home',
  },
  {
    title: 'My Courses',
    desc: 'All your enrolled courses and your progress in each.',
    icon: 'layers',
    cat: 'Getting around',
    guide: 'student-my-courses',
  },
  {
    title: 'My Planner',
    desc: 'Deadlines, to-dos and personal goals.',
    icon: 'calendar',
    cat: 'Getting around',
    guide: 'my-planner',
  },
  // ── Learning ────────────────────────────────────────────────────
  {
    title: 'Course Page',
    desc: 'Overview, Study, Tasks, Practice and Grades.',
    icon: 'book',
    cat: 'Learning',
    guide: 'student-course-page',
  },
  // ── Assessments ─────────────────────────────────────────────────
  {
    title: 'Quizzes & Tests',
    desc: 'Starting, resuming and reviewing practice tests.',
    icon: 'target',
    cat: 'Assessments',
    guide: 'student-quizzes-tests',
  },
  {
    title: 'Proctored Assessments',
    desc: "What's monitored, warnings and auto-submit rules.",
    icon: 'shield',
    cat: 'Assessments',
    guide: 'student-proctored-assessments',
  },
  {
    title: 'Case Studies',
    desc: 'Individual and group phases, roles and scoring.',
    icon: 'clipboard',
    cat: 'Assessments',
    guide: 'student-case-study',
  },
  {
    title: 'Projects',
    desc: 'Steps, submissions, group work and grading.',
    icon: 'folder',
    cat: 'Assessments',
    guide: 'student-projects',
  },
  // ── Growth ──────────────────────────────────────────────────────
  {
    title: 'Challenges',
    desc: 'Daily aptitude and weekly coding challenges.',
    icon: 'flame',
    cat: 'Growth',
    guide: 'student-challenges',
  },
  {
    title: 'Catch-up Tracks',
    desc: "Targeted revision tracks when a topic isn't sticking.",
    icon: 'zap',
    cat: 'Growth',
    guide: 'catchup-tracks',
  },
  {
    title: 'Remedial Outcomes',
    desc: 'See whether your catch-up effort moved the needle.',
    icon: 'trendDown',
    cat: 'Growth',
    guide: 'remedial-outcomes',
  },
  {
    title: 'Mentoring',
    desc: 'Your mentor, 1:1s, and the confidential Wellbeing Cell.',
    icon: 'chat',
    cat: 'Growth',
    guide: 'student-mentoring',
  },
  // ── Your account ────────────────────────────────────────────────
  {
    title: 'Profile & resume',
    desc: 'Edit your profile, add verified records, build your résumé.',
    icon: 'user',
    cat: 'Your account',
    guide: 'student-profile',
  },
  {
    title: 'Attendance',
    desc: 'Your attendance percentage, trends and safe margin.',
    icon: 'chart',
    cat: 'Your account',
    guide: 'student-attendance',
  },
  {
    title: 'Personality',
    desc: 'Take the Big Five assessment and read your report.',
    icon: 'users',
    cat: 'Your account',
    guide: 'student-personality',
  },
];
