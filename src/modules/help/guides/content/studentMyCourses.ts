// studentMyCourses.ts — Student › My Courses guide.
import type { GuideDoc } from '../types';

export const studentMyCoursesGuide: GuideDoc = {
  eyebrow: '{{brand}} · Student',
  title: 'My Courses',
  standfirst:
    "All your courses in one place. My Courses shows what you're taking this semester with your progress in each, and opening any course takes you into its full course page.",
  audiences: ['Student'],
  footer: '{{brand}} · My Courses — student guide · v1',
  sections: [
    {
      id: 'what',
      num: '01',
      title: 'What it is',
      blocks: [
        {
          type: 'prose',
          lead: true,
          text: "My Courses is your list of every course you're enrolled in — the single place to see them all and jump into any one.",
        },
        { type: 'prose', text: "You'll find it under **Learn** in the navigation." },
      ],
    },
    {
      id: 'shows',
      num: '02',
      title: 'What each course shows',
      blocks: [
        {
          type: 'prose',
          text: 'Each course sits on its own card with the essentials at a glance:',
        },
        {
          type: 'bullets',
          items: [
            '**Progress** — how far through the course you are.',
            '**Semester and credits** — where it sits in your programme.',
            "**Final grade** — once it's in.",
            '**Open** — to go into the course page.',
          ],
        },
      ],
    },
    {
      id: 'open',
      num: '03',
      title: 'Opening a course',
      blocks: [
        {
          type: 'prose',
          text: "Click **Open** on any course and you land on its **course page** — the full workspace for that course, with its units, materials, what's due, and how you're doing. (See the Course Page guide for what's there.)",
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
              q: 'Where do I find My Courses?',
              open: true,
              a: "Under **Learn** in the navigation — it lists every course you're enrolled in.",
            },
            {
              q: 'What happens when I open a course?',
              a: "You go to that course's full **course page**, where all its content, deadlines and progress live.",
            },
            {
              q: 'Can I see my grade?',
              a: "Yes — each course card shows your final grade once it's available.",
            },
          ],
        },
      ],
    },
  ],
};
