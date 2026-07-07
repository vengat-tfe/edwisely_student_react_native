// studentCaseStudy.ts — Student › Case Study guide.
import type { GuideDoc } from '../types';

export const studentCaseStudyGuide: GuideDoc = {
  eyebrow: '{{brand}} · Student',
  title: 'Case Studies',
  standfirst:
    "Step into a real scenario and reason your way through it. In a case study you pick a case, take on a role, work it out on your own, then bring it to your group — and you're scored on how you think, not on one right answer. This walks through the whole flow, from picking a case to reading your report.",
  audiences: ['Student'],
  footer: '{{brand}} · Case Studies — student guide · v1',
  sections: [
    {
      id: 'what',
      num: '01',
      title: 'What it is',
      blocks: [
        {
          type: 'prose',
          lead: true,
          text: "A case study puts a **real-world scenario** in front of you. You take on a **role**, work through the problem — first by yourself, then with your group — and you're judged on how you analyse and decide, not on ticking the right box.",
        },
        {
          type: 'prose',
          text: 'It runs in two parts: an **individual phase** where you form your own view, and a **group phase** where the team works it through together. At the end you get a report on how you did.',
        },
      ],
    },
    {
      id: 'find',
      num: '02',
      title: 'Where to find it',
      blocks: [
        {
          type: 'prose',
          text: 'Case studies come to you through **My Faculty**. Open your faculty feed and **filter by type → Case Study** to find the ones set for you, and open one to start. Everything — picking, working and your report — happens from there.',
        },
      ],
    },
    {
      id: 'flow',
      num: '03',
      title: 'How it flows',
      blocks: [
        { type: 'prose', text: 'From opening a case to seeing your score, the path is:' },
        {
          type: 'lifecycle',
          stages: ['Pick a case', 'Read the brief', 'Individual', 'Group', 'Report'],
        },
      ],
    },
    {
      id: 'pick',
      num: '04',
      title: 'Picking a case & your role',
      blocks: [
        {
          type: 'prose',
          text: 'If your faculty lets students choose, you pick from the **available cases** — read what each is about and **pick the one** you want to take on.',
        },
        {
          type: 'callout',
          tone: 'warning',
          text: "**You have a window, and it's first come, first served.** When selection is open to students, a **countdown** runs for how long you have to choose — and each case can only go to so many students, so a popular one can be **taken** before you get to it. Pick promptly: decide early rather than leaving it to the last second.",
        },
        {
          type: 'callout',
          tone: 'info',
          text: "**Your role is revealed when the case opens.** You don't choose it — once you've picked a case and it begins, you find out which role you're playing, and that shapes the tasks that are yours.",
        },
      ],
    },
    {
      id: 'brief',
      num: '05',
      title: 'The brief',
      blocks: [
        {
          type: 'prose',
          text: 'Before you dive in, the **case brief** gives you everything you need:',
        },
        {
          type: 'bullets',
          items: [
            "**The case and the scenario** — the situation you're reasoning about.",
            '**Learning objectives** — what the case is meant to build.',
            "**What you'll need to do** — the tasks that fall to your role.",
            '**Other roles in the case** — who else is at the table.',
          ],
        },
      ],
    },
    {
      id: 'individual',
      num: '06',
      title: 'The individual phase',
      blocks: [
        {
          type: 'prose',
          text: 'First you work the case **on your own**. Read the scenario, think it through, and **make your notes** as you form your position — this is your chance to come to the group with a view of your own.',
        },
        {
          type: 'prose',
          text: "There's a time limit, so keep an eye on the clock, and **submit the individual phase** when you're ready. What you submit here counts toward your score and sets you up for the group.",
        },
      ],
    },
    {
      id: 'group',
      num: '07',
      title: 'The group phase',
      blocks: [
        {
          type: 'prose',
          text: 'Next you **enter the group phase** and work the case together, each playing your role:',
        },
        {
          type: 'bullets',
          items: [
            "**In the room** — you see your team and everyone's role.",
            '**Your contribution** — add your part, informed by the notes you made solo.',
            '**Contribution by member** — see how the group is pulling together.',
            "**Submit the phase** when the group's work is done.",
          ],
        },
      ],
    },
    {
      id: 'report',
      num: '08',
      title: 'Your report',
      blocks: [
        {
          type: 'prose',
          text: "When it's marked, you get a report on both what you did and how the group did:",
        },
        {
          type: 'bullets',
          items: [
            '**Overall score** — your result on the case.',
            '**Rubric breakdown** — each criterion and your rating on it.',
            '**Strengths and areas to improve** — what you did well and where to sharpen.',
            '**Key findings and contributions** — the standout points, and a **contribution by member** view for the group rubric report.',
          ],
        },
      ],
    },
    {
      id: 'recipes',
      num: '09',
      title: 'How to…',
      blocks: [
        {
          type: 'recipe',
          title: 'Start a case study',
          goal: 'start',
          steps: [
            'Open **My Faculty** and filter by **type → Case Study**.',
            'If you get to choose, **pick a case quickly** — the selection window is timed and cases go first come, first served.',
            'Read the brief — your role is revealed as it opens.',
          ],
        },
        {
          type: 'recipe',
          title: 'Work the individual phase',
          goal: 'individual',
          steps: [
            '**Start the individual phase** and read the scenario.',
            'Make your **notes** as you form your view.',
            '**Submit** before the time runs out.',
          ],
        },
        {
          type: 'recipe',
          title: 'Do the group phase',
          goal: 'group',
          steps: [
            '**Enter the group phase** and see your role in the room.',
            'Add **your contribution** and work with the team.',
            "**Submit the phase** when you're done.",
          ],
        },
      ],
    },
    {
      id: 'faq',
      num: '10',
      title: 'Tips & FAQs',
      blocks: [
        {
          type: 'faq',
          items: [
            {
              q: 'How do I get to a case study?',
              open: true,
              a: 'Through **My Faculty** — open the feed and filter by type → Case Study. The whole flow, from picking a case to your report, runs from there.',
            },
            {
              q: 'Do I choose my case, and is there a time limit?',
              a: "If your faculty opens selection to students, yes — but there's a **timed window** to choose, and cases are **first come, first served**, so a popular case can be taken before you reach it. Pick early rather than waiting.",
            },
            {
              q: 'Do I choose my role?',
              a: 'No. You pick the **case**, and your **role** is revealed when the case opens. Your role decides which tasks are yours.',
            },
            {
              q: 'Why is there an individual phase and a group phase?',
              a: 'The individual phase makes sure you form your own view first; the group phase is where you bring it together with your team. Both count toward your result.',
            },
            {
              q: "What's in my report?",
              a: 'Your overall score, a rubric breakdown criterion by criterion, your strengths and areas to improve, and — for the group — how each member contributed.',
            },
          ],
        },
      ],
    },
  ],
};
