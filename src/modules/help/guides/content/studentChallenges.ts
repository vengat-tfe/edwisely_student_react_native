// studentChallenges.ts — Student › Challenges guide.
import type { GuideDoc } from '../types';

export const studentChallengesGuide: GuideDoc = {
  eyebrow: '{{brand}} · Student',
  title: 'Challenges',
  standfirst:
    "A daily habit that keeps you sharp. Challenges gives you a fresh aptitude question every day and a coding challenge every week — with a streak to protect, stats on how you're doing, and a class leaderboard to measure yourself against.",
  audiences: ['Student'],
  footer: '{{brand}} · Challenges — student guide · v1',
  sections: [
    {
      id: 'what',
      num: '01',
      title: 'What it is',
      blocks: [
        {
          type: 'prose',
          lead: true,
          text: 'Challenges is your daily brain workout: quick problems you solve to keep skills fresh, build a streak, and see how you stack up against your class. Open it from the **Challenge** card on your Home.',
        },
      ],
    },
    {
      id: 'kinds',
      num: '02',
      title: 'Two kinds of challenge',
      blocks: [
        {
          type: 'miniGrid',
          items: [
            {
              title: 'Daily aptitude',
              body: 'A new aptitude question each day — the quick one to keep your streak alive.',
            },
            {
              title: 'Weekly coding',
              body: 'A coding challenge each week for something meatier to sink your teeth into.',
            },
          ],
        },
      ],
    },
    {
      id: 'solve',
      num: '03',
      title: "Today's challenge & your streak",
      blocks: [
        {
          type: 'prose',
          text: "Each day, **solve** today's challenge to keep your **streak** going — miss a day and the streak resets, so it's worth the couple of minutes. After you answer, you can open the **solution** to see how it's done.",
        },
      ],
    },
    {
      id: 'stats',
      num: '04',
      title: 'Your stats',
      blocks: [
        {
          type: 'prose',
          text: "Challenges tracks how you're doing over time — your streak, and your **accuracy by topic**, so you can see which kinds of problem you're strong on and which need work.",
        },
      ],
    },
    {
      id: 'leaderboard',
      num: '05',
      title: 'The leaderboard',
      blocks: [
        {
          type: 'prose',
          text: "See where you stand against your classmates: a **daily leaderboard** for the day's challenge, and a **full class leaderboard** for the bigger picture. A bit of friendly competition to keep you coming back.",
        },
      ],
    },
    {
      id: 'past',
      num: '06',
      title: 'Past challenges',
      blocks: [
        { type: 'prose', text: "Everything you've attempted is kept, so you can go back over it:" },
        {
          type: 'bullets',
          items: [
            '**Filter** by kind — aptitude or coding.',
            '**Search** for a topic or a specific question.',
            '**Review** any past challenge and its **solution** to learn from it.',
          ],
        },
      ],
    },
    {
      id: 'faq',
      num: '07',
      title: 'Tips & FAQs',
      blocks: [
        {
          type: 'faq',
          items: [
            {
              q: 'What kinds of challenge are there?',
              open: true,
              a: 'A **daily aptitude** question and a **weekly coding** challenge — one quick, one meatier.',
            },
            {
              q: 'How does the streak work?',
              a: 'Solve the daily challenge each day to extend your streak. Miss a day and it resets — so the habit is the point.',
            },
            {
              q: 'Can I see how I compare to my class?',
              a: "Yes — there's a daily leaderboard for the day's challenge and a full class leaderboard for the overall standings.",
            },
            {
              q: 'Can I go back over old challenges?',
              a: 'Yes. Past challenges are searchable and filterable by aptitude or coding, and you can review any one with its solution.',
            },
          ],
        },
      ],
    },
  ],
};
