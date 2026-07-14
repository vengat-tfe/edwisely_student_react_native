// studentPersonality.ts — Student › Personality guide.
import type { GuideDoc } from '../types';

export const studentPersonalityGuide: GuideDoc = {
  eyebrow: '{{brand}} · Student',
  title: 'Personality',
  standfirst:
    'A short assessment that shows how you tick as a learner. Take it and you get your personality type, a breakdown of your traits, and a report you can revisit — so you understand your own strengths and study in a way that suits you.',
  audiences: ['Student'],
  footer: '{{brand}} · Personality — student guide · v1',
  sections: [
    {
      id: 'what',
      num: '01',
      title: 'What it is',
      blocks: [
        {
          type: 'prose',
          lead: true,
          text: "Personality is a quick assessment that helps you **know how you tick** — the way you learn, focus and work best. You'll find it under **Progress** in the navigation.",
        },
      ],
    },
    {
      id: 'take',
      num: '02',
      title: 'Taking the assessment',
      blocks: [
        {
          type: 'prose',
          text: "Take the assessment when you're ready — it's short. Your answers build a picture of your **type** and your **traits**, and you can come back and see how it changes over time.",
        },
      ],
    },
    {
      id: 'result',
      num: '03',
      title: 'Your result',
      blocks: [
        {
          type: 'prose',
          text: "Once you've taken it, your result lays out who you are as a learner:",
        },
        {
          type: 'bullets',
          items: [
            '**Your type** — the overall read on how you work.',
            '**Your traits** — a breakdown across dimensions, shown as a radar so you can see your shape at a glance.',
            '**Your strengths** — what you naturally do well.',
            "**A full report** — open **View report** for the detail, and see **this semester's progress**.",
          ],
        },
      ],
    },
    {
      id: 'why',
      num: '04',
      title: "Why it's worth doing",
      blocks: [
        {
          type: 'prose',
          text: "Knowing your strengths and how you learn helps you play to them — choosing study methods that fit, leaning on what you're good at, and being aware of where you might need to push. It's about understanding yourself, not being boxed in.",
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
              q: 'Where do I find it?',
              open: true,
              a: 'Under **Progress** in the navigation, alongside your other progress views.',
            },
            {
              q: 'What do I get from it?',
              a: 'Your learner type, a radar of your traits, your strengths, and a full report you can revisit — plus how your result is progressing this semester.',
            },
            {
              q: 'Is there a right or wrong result?',
              a: "No. It's a read on how you learn best, meant to help you understand yourself and study in a way that suits you — there's no good or bad type.",
            },
          ],
        },
      ],
    },
  ],
};
