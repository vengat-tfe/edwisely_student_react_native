// studentHome.ts — Student › Home guide.
import type { GuideDoc } from '../types';

export const studentHomeGuide: GuideDoc = {
  eyebrow: '{{brand}} · Student',
  title: 'Home',
  standfirst:
    'Your starting point every day. Home brings your progress, your day, your courses and your nudges together as a set of cards you can rearrange to suit yourself — so the first thing you see is exactly what you need to get going.',
  audiences: ['Student'],
  footer: '{{brand}} · Home — student guide · v1',
  sections: [
    {
      id: 'what',
      num: '01',
      title: 'What it is',
      blocks: [
        {
          type: 'prose',
          lead: true,
          text: "Home is your personalized dashboard — the first screen you land on. It gathers everything that matters right now into one place: how you're doing, what's due, what to pick back up, and what {{ai}} thinks you should look at next.",
        },
        {
          type: 'prose',
          text: "It's built from a **stats strip** at the top and a set of **cards** arranged in two columns, and you can shape the whole thing around how you like to work.",
        },
      ],
    },
    {
      id: 'stats',
      num: '02',
      title: 'Your stats strip',
      blocks: [
        {
          type: 'prose',
          text: 'Across the very top sits a strip of your key numbers — the quick pulse of how you\'re tracking, like your **streak** and overall progress. It\'s the at-a-glance answer to "how am I doing?" before you dig into anything.',
        },
      ],
    },
    {
      id: 'cards',
      num: '03',
      title: 'Every section on Home',
      blocks: [
        {
          type: 'prose',
          lead: true,
          text: "Below the stats strip, Home is made of cards. Here's each one and what it's for:",
        },
        {
          type: 'bullets',
          items: [
            "**Insights** — nudges about your learning: where you're slipping, what to catch up on, and what's going well, each with a quick action (including starting a catch-up track).",
            '**My courses** — your enrolled courses, so you can jump straight back into where you left off.',
            "**My plan** — a snapshot of your planner: what's due and what you've lined up, without leaving Home.",
            '**Timetable** — your classes for today and the week ahead, at a glance.',
            "**Faculty wall** — posts and announcements from your faculty, so you don't miss anything they share.",
            '**Knowledge bytes** — bite-sized learning snippets to pick up something new in a spare minute.',
            '**Challenge** — a daily challenge to keep your streak alive and your practice ticking over.',
            '**Play & learn** — learning games and the arcade, for practising the fun way.',
            "**Momentum** — your recent activity and streak: a read on how consistent you've been lately.",
            "**Wellbeing** — a gentle check-in on how you're doing, with support close by if you need it.",
            '**Peers** — what your classmates are up to: a bit of friendly comparison and a sense of the community around you.',
          ],
        },
      ],
    },
    {
      id: 'customize',
      num: '04',
      title: 'Make it yours',
      blocks: [
        { type: 'prose', text: "Home isn't fixed — the cards are yours to arrange:" },
        {
          type: 'bullets',
          items: [
            '**Reorder** cards within the two columns so what matters most to you sits at the top.',
            "**Hide** any card you don't use, to keep Home focused.",
            'Turn on **customize** to rearrange, and **reset the layout** any time to go back to the default.',
          ],
        },
      ],
    },
    {
      id: 'shortcuts',
      num: '05',
      title: 'Shortcuts from Home',
      blocks: [
        {
          type: 'prose',
          text: 'A few things are always a tap away: a **search** to jump to any part of the app, a **stats** panel for a fuller look at your progress, and quick **knowledge bytes** you can open and learn from on the spot.',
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
              q: "Can I change what's on my Home?",
              open: true,
              a: "Yes. Turn on **customize** to reorder the cards across the two columns and hide the ones you don't use — and reset to the default whenever you like.",
            },
            {
              q: "What's the Insights card for?",
              a: "It's where {{ai}} flags things about your learning — topics you're behind on, things going well — with a quick action to do something about it, like opening a catch-up track.",
            },
            {
              q: 'What does the stats strip show?',
              a: "Your key numbers at a glance, such as your streak and overall progress — the quick pulse of how you're doing before you dive in.",
            },
            {
              q: 'Where do the announcements on the Faculty wall come from?',
              a: "From your faculty — Home surfaces their latest posts so you always see what they've shared.",
            },
          ],
        },
      ],
    },
  ],
};
