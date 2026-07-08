// studentAttendance.ts — Student › Attendance guide.
import type { GuideDoc } from '../types';

export const studentAttendanceGuide: GuideDoc = {
  eyebrow: '{{brand}} · Student',
  title: 'Attendance',
  standfirst:
    'Your attendance, clearly laid out. See your overall percentage, how it breaks down by course and by mode of teaching, your weekly trend, and how many classes you can still afford to miss — so there are no nasty surprises.',
  audiences: ['Student'],
  footer: '{{brand}} · Attendance — student guide · v1',
  sections: [
    {
      id: 'what',
      num: '01',
      title: 'What it is',
      blocks: [
        {
          type: 'prose',
          lead: true,
          text: "Attendance shows how much class you've been making — overall and course by course. You'll find it under **Progress** in the navigation.",
        },
      ],
    },
    {
      id: 'shows',
      num: '02',
      title: 'What it shows',
      blocks: [
        {
          type: 'bullets',
          items: [
            '**Overall attendance** — your percentage across everything, with your **present** and **absent** counts.',
            "**By course** — how you're doing in each course, so you can spot the one that's slipping.",
            '**By mode of teaching** — a breakdown that shows where most of your teaching happens.',
            '**Weekly trend** — how your attendance has moved over recent weeks.',
            '**A calendar** — your attendance day by day.',
          ],
        },
      ],
    },
    {
      id: 'budget',
      num: '03',
      title: 'How many you can miss',
      blocks: [
        {
          type: 'callout',
          tone: 'info',
          text: '**Know your margin.** Attendance tells you how many classes you can still miss before you drop below the requirement — so you can plan around it and never get caught out by a shortfall.',
        },
      ],
    },
    {
      id: 'faq',
      num: '04',
      title: 'Tips & FAQs',
      blocks: [
        {
          type: 'faq',
          items: [
            {
              q: 'Where do I find my attendance?',
              open: true,
              a: 'Under **Progress** in the navigation.',
            },
            {
              q: 'Can I see attendance per course?',
              a: "Yes — there's an overall view and a **by course** breakdown, so you can see exactly where you stand in each.",
            },
            {
              q: "How do I know if I'm at risk?",
              a: 'The page shows how many classes you can still afford to miss before you fall below the requirement — watch that margin.',
            },
          ],
        },
      ],
    },
  ],
};
