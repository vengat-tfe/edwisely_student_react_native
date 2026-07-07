// studentProjects.ts — Student › Projects guide.
import type { GuideDoc } from '../types';

export const studentProjectsGuide: GuideDoc = {
  eyebrow: '{{brand}} · Student',
  title: 'Projects',
  standfirst:
    "Where your project work lives. Each project is broken into weighted steps with their own deadlines and accepted file types, so you always know what to hand in and by when — whether you're working solo or in a group — and each step moves through clear states from locked all the way to graded.",
  audiences: ['Student'],
  footer: '{{brand}} · Projects — student guide · v1',
  sections: [
    {
      id: 'what',
      num: '01',
      title: 'What it is',
      blocks: [
        {
          type: 'prose',
          lead: true,
          text: 'Projects is where you work through the longer, multi-step assignments your faculty set — the ones that run over days or weeks rather than a single sitting.',
        },
        {
          type: 'prose',
          text: 'Every project is laid out as a series of **steps**, each with its own deadline and its own share of the marks, so a big piece of work becomes a clear sequence of smaller, gradeable ones.',
        },
      ],
    },
    {
      id: 'mode',
      num: '02',
      title: 'On your own or in a group',
      blocks: [
        {
          type: 'prose',
          text: "A project is either **individual** — your own work — or a **group** project you do as a team. It may be tied to one of your courses or run as an independent project. The project tells you which up front, so you know who you're working with and what's yours to deliver.",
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
          text: "Open a project and you'll see its steps in order. Each step carries:",
        },
        {
          type: 'bullets',
          items: [
            "**What to do** and **when it's due**.",
            "A **weight** — how much of the project's marks that step is worth.",
            'The **accepted file types** for its submission (see below).',
            'Its own **rubric** — the criteria your work will be judged on.',
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: "**Steps can unlock in order.** Some steps stay **locked** until you've finished the one before — a proposal signed off before the build, say — so you always know exactly what to work on next.",
        },
      ],
    },
    {
      id: 'submit',
      num: '04',
      title: 'Submission types',
      blocks: [
        {
          type: 'prose',
          text: "Each step spells out **which file types it accepts**, and you submit by attaching, uploading or dragging in a file that matches. What's allowed depends on the step:",
        },
        {
          type: 'bullets',
          items: [
            '**Documents** — a write-up or proposal as PDF, Word, Markdown or text.',
            '**Code & archives** — a build or codebase zipped up (ZIP, TAR).',
            '**Images** — diagrams or design work.',
            '**A link** — where the deliverable lives online, for some steps.',
          ],
        },
        {
          type: 'prose',
          text: "If a file doesn't match the accepted types for that step, it won't be accepted — so check the step's list before you upload.",
        },
      ],
    },
    {
      id: 'states',
      num: '05',
      title: 'The states of a step',
      blocks: [
        {
          type: 'prose',
          text: "Every step shows where it stands, so you always know what's done and what's on you:",
        },
        {
          type: 'bullets',
          items: [
            '**Locked** — not open yet; it unlocks once the previous step is complete.',
            '**In progress** — open and waiting for your submission.',
            "**Submitted** — you've handed it in (with the time it was submitted).",
            "**Graded** — it's been marked, with your score and feedback.",
            "**Overdue** — the deadline has passed and it isn't in yet — get it submitted.",
          ],
        },
      ],
    },
    {
      id: 'grades',
      num: '06',
      title: 'Grades & feedback',
      blocks: [
        {
          type: 'prose',
          text: "Once a step is **Graded**, you'll see your score against that step's rubric and any **feedback** your faculty left. Because each step is weighted, your project mark builds up as the steps are graded — so you can see how you're doing before the whole thing is finished.",
        },
      ],
    },
    {
      id: 'recipes',
      num: '07',
      title: 'How to…',
      blocks: [
        {
          type: 'recipe',
          title: 'Submit a project step',
          goal: 'submit',
          steps: [
            "Open the project and find the step that's **In progress**.",
            "Prepare your work in one of the step's **accepted file types**.",
            'Attach or drag it in and **submit** — the step moves to Submitted.',
          ],
        },
        {
          type: 'recipe',
          title: "See what's left to do",
          goal: 'track',
          steps: [
            'Open the project and read the step states.',
            '**In progress** steps are on you now; **Locked** ones open later.',
            'Watch the deadlines so nothing tips into **Overdue**.',
          ],
        },
        {
          type: 'recipe',
          title: 'Check your grade and feedback',
          goal: 'grades',
          steps: [
            'Open a step marked **Graded**.',
            "Read your score against the rubric and your faculty's feedback.",
            'Use it to sharpen the next step.',
          ],
        },
      ],
    },
    {
      id: 'faq',
      num: '08',
      title: 'Tips & FAQs',
      blocks: [
        {
          type: 'faq',
          items: [
            {
              q: 'What can I submit for a step?',
              open: true,
              a: "Whatever that step accepts — it lists the allowed file types. That might be a document (PDF, Word, Markdown, text), a zipped codebase (ZIP, TAR), an image, or a link. A file that doesn't match won't be accepted.",
            },
            {
              q: 'What do the step states mean?',
              a: '**Locked** (opens after the previous step), **In progress** (waiting for you), **Submitted** (handed in), **Graded** (marked, with feedback), and **Overdue** (past the deadline and not yet in).',
            },
            {
              q: 'Why is a step locked?',
              a: 'Some projects unlock steps in order, so you finish one stage before the next opens. Complete the step before it and the locked one opens up.',
            },
            {
              q: 'How is a project marked?',
              a: "Each step has a weight and a rubric. As steps are graded, your score builds up toward the project total — so you can see your progress before it's all done.",
            },
            {
              q: "How do I know if it's a group project?",
              a: "The project tells you whether it's individual or group. For a group project you work as a team on the shared steps.",
            },
          ],
        },
      ],
    },
  ],
};
