// Fake Help Center data — FAQs + feature-guide docs only (still local, no API).
// Tickets are now real (Freshdesk): see hooks/useTickets.ts + services/.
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

export const HELP_DOCS: HelpDoc[] = [
  {
    title: 'Getting started',
    desc: 'A tour of the dashboard and key features.',
    icon: 'home',
    cat: 'Basics',
  },
  {
    title: 'Customising your theme',
    desc: 'Personalise your dashboard look.',
    icon: 'sparkles',
    cat: 'Basics',
  },
  {
    title: 'Courses & study decks',
    desc: 'Using units, decks, materials and practice.',
    icon: 'book',
    cat: 'Learning',
  },
  {
    title: 'Knowledge bytes',
    desc: 'Bite-sized concept cards and how to use them.',
    icon: 'bulb',
    cat: 'Learning',
  },
  {
    title: 'Taking an objective test',
    desc: 'Instructions, palette, marking and submitting.',
    icon: 'target',
    cat: 'Assessments',
  },
  {
    title: 'Coding tests',
    desc: 'Using the editor, running and submitting solutions.',
    icon: 'code',
    cat: 'Assessments',
  },
  {
    title: 'Challenges & games',
    desc: 'Daily/weekly challenges, streaks and the arcade.',
    icon: 'flame',
    cat: 'Engagement',
  },
  {
    title: 'Discussions & doubts',
    desc: 'Posting questions and joining course threads.',
    icon: 'chat',
    cat: 'Engagement',
  },
  {
    title: 'Profile & resume',
    desc: 'Editing your profile and building a resume.',
    icon: 'user',
    cat: 'Your account',
  },
  {
    title: 'Attendance & grades',
    desc: 'Reading your attendance and gradebook.',
    icon: 'trend',
    cat: 'Your account',
  },
  {
    title: 'Personality assessment',
    desc: 'Taking the Big Five and reading your report.',
    icon: 'users',
    cat: 'Your account',
  },
  {
    title: 'My planner & goals',
    desc: 'Setting weekly goals and tracking tasks.',
    icon: 'calendarCheck',
    cat: 'Your account',
  },
];
