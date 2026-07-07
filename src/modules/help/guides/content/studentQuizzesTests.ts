// studentQuizzesTests.ts — Student › Quizzes & Tests guide.
import type { GuideDoc } from '../types';

export const studentQuizzesTestsGuide: GuideDoc = {
  eyebrow: '{{brand}} · Student',
  title: 'Quizzes & Tests',
  standfirst:
    "Practice tests, on your terms. Quizzes & Tests lets you test yourself subject by subject — pick up a test you've already started, or set the scope you want (a few topics or a whole unit) and start a fresh one.",
  audiences: ['Student'],
  footer: '{{brand}} · Quizzes & Tests — student guide · v1',
  sections: [
    {
      id: 'what',
      num: '01',
      title: 'What it is',
      blocks: [
        {
          type: 'prose',
          lead: true,
          text: "Quizzes & Tests is where you practise for your subjects — self-made tests you take to check what's sticking and find what isn't. You'll find it under **Practice**.",
        },
        {
          type: 'prose',
          text: 'Everything is organised by **subject** (and semester), so you can go straight to the one you want to work on.',
        },
      ],
    },
    {
      id: 'start',
      num: '02',
      title: 'Starting a test',
      blocks: [
        {
          type: 'prose',
          text: 'To begin something new, you set the **scope** — how much of the subject the test should cover:',
        },
        {
          type: 'bullets',
          items: [
            '**Pick the topics** you want to focus on, or',
            '**test a whole unit** in one go.',
            'Then **Start** — the test is built to the scope you chose.',
          ],
        },
        {
          type: 'prose',
          text: 'This is what makes it flexible: you decide whether to drill a couple of shaky topics or rehearse a full unit before an exam.',
        },
      ],
    },
    {
      id: 'active',
      num: '03',
      title: 'Picking up where you left off',
      blocks: [
        {
          type: 'prose',
          text: "You don't have to finish a test in one sitting. An **active** test — one you've started but not completed — is waiting for you to resume, so you can carry on from where you stopped.",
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
              q: 'Where do I find Quizzes & Tests?',
              open: true,
              a: 'Under **Practice**. Tests are grouped by subject so you can go straight to the one you want.',
            },
            {
              q: 'How do I decide what a test covers?',
              a: 'You set the **scope** — pick specific topics, or test a whole unit — then start. The test is built to match.',
            },
            {
              q: 'Can I pause a test and come back?',
              a: "Yes. A test you've started shows up as **active**, so you can pick it back up and continue where you left off.",
            },
            {
              q: 'What are these tests for?',
              a: "They're practice — a low-stakes way to check what you know, spot the gaps, and rehearse before the real assessments.",
            },
          ],
        },
      ],
    },
  ],
};
