// studentCatchupTracks.ts — Student › Catch-up Tracks guide.
import type { GuideDoc } from '../types';

export const studentCatchupTracksGuide: GuideDoc = {
  eyebrow: '{{brand}} · Student',
  title: 'Catch-up Tracks',
  standfirst:
    "A short, guided way to catch back up. When a topic isn't sticking — whether {{ai}} spots it, your faculty flag it, or you decide it yourself — a catch-up track lays out clear steps (practice, reading, videos and quick checks) to close the gap, at your own pace.",
  audiences: ['Student'],
  footer: '{{brand}} · Catch-up Tracks — student guide · v1',
  sections: [
    {
      id: 'what',
      num: '01',
      title: 'What it is',
      blocks: [
        {
          type: 'prose',
          lead: true,
          text: "A catch-up track is a **short guided path** built to help you get back on top of specific topics — the ones you're behind on or that didn't quite land the first time.",
        },
        {
          type: 'prose',
          text: 'Instead of leaving you to work out where to start, it lays out the exact steps to work through, in order.',
        },
      ],
    },
    {
      id: 'types',
      num: '02',
      title: 'The three ways a track starts',
      blocks: [
        {
          type: 'prose',
          lead: true,
          text: 'A catch-up track can come to you, or you can start one yourself:',
        },
        { type: 'subhead', text: 'From an insight' },
        {
          type: 'prose',
          text: 'When {{ai}} notices you slipping on a topic, it raises an **insight** — a nudge like "you\'re a couple of topics behind in Database Systems" — with a **Catch up now** button that opens a track aimed right at those topics. This is the most common way a track appears: the system spots the gap and offers the fix.',
        },
        { type: 'subhead', text: 'Self-initiated' },
        {
          type: 'prose',
          text: "You don't have to wait to be told. Start your own track any time: **choose the topics** you want to shore up — before an exam, or on something you know you're shaky on — and a track is built around them. It puts you in control of your own revision.",
        },
        { type: 'subhead', text: 'Set by your faculty' },
        {
          type: 'prose',
          text: 'Your faculty can also set a track for you or your class, usually after an assessment, to bring everyone back up on what they struggled with.',
        },
      ],
    },
    {
      id: 'steps',
      num: '03',
      title: 'The steps',
      blocks: [
        {
          type: 'prose',
          text: 'However it started, a track is a handful of steps, each a different way to learn:',
        },
        {
          type: 'bullets',
          items: [
            '**Practice** — questions to rebuild the skill.',
            '**Read** — a resource or link to go through.',
            '**Watch** — a short video.',
            "**Checkpoint** — a quick check that you've got it before moving on.",
          ],
        },
        {
          type: 'prose',
          text: 'Work through them in order, **mark each step done** as you finish, and jot a **note** if you want to remember something.',
        },
      ],
    },
    {
      id: 'progress',
      num: '04',
      title: 'Your progress',
      blocks: [
        {
          type: 'prose',
          text: "As you complete steps, the track fills up toward done — so you can always see how much is left and pick up exactly where you stopped. Take it at your own pace; it waits for you. And once it's done, the difference it made is captured for you to look back on.",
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
          title: 'Catch up on something you were nudged about',
          goal: 'from insight',
          steps: [
            'Tap **Catch up now** on the insight.',
            'Work through the first step and **mark it done**.',
            'Keep going — the track saves your place.',
          ],
        },
        {
          type: 'recipe',
          title: 'Start your own catch-up',
          goal: 'self-initiated',
          steps: [
            'Start a new catch-up track and **choose the topics** you want to revise.',
            'Work through the steps it builds for you.',
            "Finish with the **checkpoint** to confirm it's stuck.",
          ],
        },
        {
          type: 'recipe',
          title: 'Finish a track',
          goal: 'finish',
          steps: [
            'Open the track and see which steps are left.',
            'Complete each one, including the checkpoint.',
            'When every step is done, the track is complete.',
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
              q: 'Where do catch-up tracks come from?',
              open: true,
              a: "Three ways: from an **insight** when {{ai}} spots you're behind, **self-initiated** when you choose topics to revise yourself, or **set by your faculty** — usually after an assessment. All three give you the same kind of guided, step-by-step track.",
            },
            {
              q: 'Can I start a catch-up myself?',
              a: "Yes. Start your own track any time and choose the topics you want to work on — great before an exam or for anything you know you're shaky on.",
            },
            {
              q: 'Do I have to finish it in one go?',
              a: "No — go at your own pace. The track remembers which steps you've done, so you can stop and come back whenever suits you.",
            },
            {
              q: "What's a checkpoint step?",
              a: 'A quick check that the topic has clicked before you move on — so you finish the track actually understanding it, not just having clicked through.',
            },
          ],
        },
      ],
    },
  ],
};
