// studentRemedialOutcomes.ts — Student › Remedial Outcomes guide.
import type { GuideDoc } from '../types';

export const studentRemedialOutcomesGuide: GuideDoc = {
  eyebrow: '{{brand}} · Student',
  title: 'Remedial Outcomes',
  standfirst:
    "Your record of every nudge and catch-up — what {{ai}} suggested, what you did about it, and the difference it made. It's the one place to see that the effort you put into catching up actually moved the needle.",
  audiences: ['Student'],
  footer: '{{brand}} · Remedial Outcomes — student guide · v1',
  sections: [
    {
      id: 'what',
      num: '01',
      title: 'What it is',
      blocks: [
        {
          type: 'prose',
          lead: true,
          text: 'Remedial Outcomes is your history of getting back on track. Every time {{ai}} nudged you about a topic — and every catch-up you did — is logged here, alongside what happened next.',
        },
        {
          type: 'prose',
          text: 'Think of it as **every nudge so far, what you did, and the change it made**, in one timeline.',
        },
      ],
    },
    {
      id: 'shows',
      num: '02',
      title: 'What each entry shows',
      blocks: [
        { type: 'prose', text: 'For each nudge or catch-up, an entry captures three things:' },
        {
          type: 'bullets',
          items: [
            '**The nudge** — what was flagged, and when.',
            "**What you did** — whether you **acted on** it, are still **in progress**, **declined**, or haven't acted yet.",
            '**The outcome** — whether things **improved** afterward.',
          ],
        },
      ],
    },
    {
      id: 'why',
      num: '03',
      title: "Why it's worth checking",
      blocks: [
        {
          type: 'bullets',
          items: [
            '**See what worked** — spot which kinds of catch-up actually lifted your results, so you lean into them.',
            "**Proof of progress** — a clear before-and-after record of the ground you've made up.",
            "**Nothing slips** — anything you declined or haven't acted on is still here if you want to come back to it.",
          ],
        },
      ],
    },
    {
      id: 'recipes',
      num: '04',
      title: 'How to…',
      blocks: [
        {
          type: 'recipe',
          title: 'Check if a catch-up paid off',
          goal: 'review',
          steps: [
            'Open Remedial Outcomes and find the nudge.',
            "See what you did and whether it's marked **Improved**.",
            'Use what worked to guide your next catch-up.',
          ],
        },
        {
          type: 'recipe',
          title: 'Pick up something you skipped',
          goal: 'revisit',
          steps: [
            'Look for entries marked **Declined** or **Not acted**.',
            'Open one that still matters.',
            "Start the catch-up now if it's worth it.",
          ],
        },
      ],
    },
    {
      id: 'faq',
      num: '05',
      title: 'Tips & FAQs',
      blocks: [
        {
          type: 'faq',
          items: [
            {
              q: 'What gets logged here?',
              open: true,
              a: "Every nudge and catch-up you've been offered — with what you did about it and whether your results improved afterward.",
            },
            {
              q: "What does 'Improved' mean?",
              a: 'That after you acted on a nudge, the thing it was about got better — the sign that the catch-up actually worked.',
            },
            {
              q: 'Does declining a nudge look bad?',
              a: "No — it's just recorded so you have the full picture. If you later decide it matters, the entry is still there to pick up.",
            },
          ],
        },
      ],
    },
  ],
};
