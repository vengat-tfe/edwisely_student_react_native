// studentMyPlanner.ts — Student › My Planner guide.
import type { GuideDoc } from '../types';

export const studentMyPlannerGuide: GuideDoc = {
  eyebrow: '{{brand}} · Student',
  title: 'My Planner',
  standfirst:
    "Your own space to stay on top of things. My Planner keeps everything you need to do in one place — deadlines and to-dos organized by when they're due — and lets you set personal goals and track your progress toward them.",
  audiences: ['Student'],
  footer: '{{brand}} · My Planner — student guide · v1',
  sections: [
    {
      id: 'what',
      num: '01',
      title: 'What it is',
      blocks: [
        {
          type: 'prose',
          lead: true,
          text: "My Planner is your personal to-do and goals space. It gathers what's coming up — your deadlines and tasks — and gives you room to add your own and to set goals you're working toward.",
        },
        {
          type: 'prose',
          text: 'It has two tabs: **Tasks** for the day-to-day, and **Goals** for the bigger things you want to hit.',
        },
      ],
    },
    {
      id: 'tasks',
      num: '02',
      title: 'Tasks',
      blocks: [
        {
          type: 'prose',
          text: "Your tasks are grouped by when they're due, so you always know what's next:",
        },
        {
          type: 'bullets',
          items: [
            '**Today, Tomorrow, This week, Later** — tasks sit under the day they belong to.',
            '**Add your own** — jot a task, pick a time (Morning, Afternoon, Evening, Night, or a specific one) and a date.',
            "**Tick it off** when it's done, and **show completed** if you want to look back.",
            '**Remove** anything you added that you no longer need.',
          ],
        },
      ],
    },
    {
      id: 'goals',
      num: '03',
      title: 'Goals',
      blocks: [
        {
          type: 'prose',
          text: 'Goals are for the things that take more than a day — finishing a topic, hitting a score, keeping a habit:',
        },
        {
          type: 'bullets',
          items: [
            '**Set a goal** with a target to aim for.',
            '**Log progress** as you go, and watch how close you are.',
            '**Edit or delete** a goal whenever your plans change.',
            "Look back over **past goals** to see what you've achieved.",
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
          title: 'Add a task for tomorrow',
          goal: 'tasks',
          steps: [
            'Open the **Tasks** tab.',
            'Add a task, set the time and date to tomorrow.',
            "It appears under **Tomorrow** — tick it off when it's done.",
          ],
        },
        {
          type: 'recipe',
          title: 'Set and track a goal',
          goal: 'goals',
          steps: [
            'Open the **Goals** tab and add a goal with a target.',
            'As you make progress, **log** it.',
            "Check the goal any time to see how far you've come.",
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
              q: 'Where do my tasks come from?',
              open: true,
              a: "Some appear automatically from your deadlines and to-dos, and you can add your own on top — everything lives together, sorted by when it's due.",
            },
            {
              q: "What's the difference between a task and a goal?",
              a: 'A **task** is a single thing to do by a date. A **goal** is something bigger you work toward over time, with a target and progress you log along the way.',
            },
            {
              q: "Can I see what I've already finished?",
              a: "Yes — turn on **show completed** for tasks, and look back over **past goals** to see everything you've done.",
            },
          ],
        },
      ],
    },
  ],
};
