// studentCoursePage.ts — Student › Course Page guide.
import type { GuideDoc } from '../types';

export const studentCoursePageGuide: GuideDoc = {
  eyebrow: '{{brand}} · Student',
  title: 'Course Page',
  standfirst:
    "Everything for one course, in one place. Open a course from My Courses and its page gives you five tabs — Overview, Study, Tasks, Practice and Grades. The Overview is the smart part: it doesn't just show the course, it tells you where you stand and what to work on next.",
  audiences: ['Student'],
  footer: '{{brand}} · Course Page — student guide · v1',
  sections: [
    {
      id: 'what',
      num: '01',
      title: 'What it is',
      blocks: [
        {
          type: 'prose',
          lead: true,
          text: 'The course page is your workspace for a single course. You reach it by opening a course from **Learn → My Courses**, and it brings everything about that course together across five tabs.',
        },
      ],
    },
    {
      id: 'overview',
      num: '02',
      title: 'Overview — your course dashboard',
      blocks: [
        {
          type: 'prose',
          text: "**Overview** is the tab you land on, and it's the one doing the thinking. As well as the basics, it reads your performance and points you at what to do next:",
        },
        {
          type: 'bullets',
          items: [
            '**Continue where you left off** — a tap straight back into the Study tab where you stopped.',
            "**Spotlight** and **Explore** — what's worth your attention right now.",
            "**Where you're slipping** — your weak topics for this course, with **Full insights** for the deeper view.",
            '**Your readiness** — how prepared you are, with **Prep with practice** to act on it.',
            "**Due soon** — what's coming up.",
            "**Topic mastery** — how well you've grasped each topic, strongest to weakest.",
            '**Course details, instructor and syllabus completed** — the essentials of the course.',
          ],
        },
      ],
    },
    {
      id: 'othertabs',
      num: '03',
      title: 'Study, Tasks, Practice & Grades',
      blocks: [
        {
          type: 'prose',
          text: 'The other four tabs each own one job — and each helps you get through the subject in a specific way:',
        },
        { type: 'subhead', text: 'Study' },
        {
          type: 'prose',
          text: "The course's **units** and the **materials** for each — the content itself, in order. *Everything to learn sits in one place, so you work through the syllabus without hunting for resources.*",
        },
        { type: 'subhead', text: 'Tasks' },
        {
          type: 'prose',
          text: "The course's **assignments**, each with its **weight**, **due date** and status — **To do**, **Submitted** or **Graded** (and \"not open yet\" for the ones that haven't started). *Nothing slips: you see exactly what's due and what's done.*",
        },
        { type: 'subhead', text: 'Practice' },
        {
          type: 'prose',
          text: "Targeted practice for the course: your **focus** areas, **best accuracy** and **running average**, **challenges**, and what you've **not attempted yet**. *Turns your weak spots into aimed practice rather than random revision.*",
        },
        { type: 'subhead', text: 'Grades' },
        {
          type: 'prose',
          text: 'Your marks for each assessment, with their **weights** and your **running average**. *You always know your standing and how each piece counted.*',
        },
      ],
    },
    {
      id: 'analytics',
      num: '04',
      title: 'The analytics behind it — insights, SWOC & mastery',
      blocks: [
        {
          type: 'prose',
          lead: true,
          text: 'What lifts the course page above a folder of content is the analytics woven into the Overview. Together they turn "here\'s the course" into "here\'s what to do about it":',
        },
        {
          type: 'bullets',
          items: [
            "**Topic mastery** — every topic scored for how well you've grasped it, with your strongest and weakest surfaced, so revision goes where it's actually needed.",
            "**Where you're slipping (your SWOC)** — your personal read on this subject: the focus areas dragging you down, gathered in one place, with **Full insights** for the detail.",
            "**Your readiness** — a single measure of how prepared you are for what's ahead, so you know whether to push on or shore up first.",
            '**Best accuracy & running average** — your performance trend, so a dip shows up early.',
          ],
        },
        {
          type: 'callout',
          tone: 'success',
          text: "**From insight straight to action.** The weak topics in **Where you're slipping** link to a **catch-up track**, and **Prep with practice** drops you into working them — so the moment the page shows you a gap, you can start closing it. That loop — see where you stand, then act — is how the course page helps you actually get through the subject.",
        },
      ],
    },
    {
      id: 'recipes',
      num: '05',
      title: 'How to…',
      blocks: [
        {
          type: 'recipe',
          title: 'Pick up where you left off',
          goal: 'study',
          steps: [
            'Open the course from **My Courses**.',
            'On **Overview**, tap **Continue where you left off**.',
            'You land in the **Study** tab at your last spot.',
          ],
        },
        {
          type: 'recipe',
          title: 'Work on your weak topics',
          goal: 'improve',
          steps: [
            "On **Overview**, read **Where you're slipping** and **Topic mastery**.",
            'Open **Full insights**, or use **Prep with practice**.',
            'Start a **catch-up** on the topics that need it.',
          ],
        },
        {
          type: 'recipe',
          title: 'Stay on top of deadlines',
          goal: 'tasks',
          steps: [
            'Check **Due soon** on the Overview.',
            'Open the **Tasks** tab for the full list, weights and statuses.',
            "Start anything that's open before it's overdue.",
          ],
        },
      ],
    },
    {
      id: 'faq',
      num: '06',
      title: 'Tips & FAQs',
      blocks: [
        {
          type: 'faq',
          items: [
            {
              q: 'How do I get to a course page?',
              open: true,
              a: 'Open a course from **Learn → My Courses** — each opens its own full page.',
            },
            {
              q: "What's on each tab?",
              a: '**Overview** (your dashboard with the analytics), **Study** (units and materials), **Tasks** (assignments with weights, due dates and status), **Practice** (targeted practice and accuracy), and **Grades** (marks, weights and running average).',
            },
            {
              q: "What is 'Where you're slipping'?",
              a: "It's your **SWOC** for the course — the weak focus areas, gathered on the Overview so you can act. It links to fuller insights and to a catch-up track.",
            },
            {
              q: 'What does topic mastery tell me?',
              a: "How well you've grasped each topic, strongest to weakest — so your revision goes where it's actually needed.",
            },
            {
              q: 'How does all this help me pass the subject?',
              a: "The tabs and analytics close the loop: content in Study, deadlines in Tasks, practice aimed by your mastery and SWOC, and insights that push you straight into catching up — so you're always working on the right thing.",
            },
          ],
        },
      ],
    },
  ],
};
