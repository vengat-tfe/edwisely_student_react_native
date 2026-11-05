// studentMentoring.ts — Student › Mentoring guide: your mentor, 1:1s, growth, and
// the confidential Wellbeing Cell.
import type { GuideDoc } from '../types';

export const studentMentoringGuide: GuideDoc = {
  eyebrow: '{{brand}} · Track',
  title: 'Mentoring',
  standfirst:
    "You're paired with a mentor who follows how you're doing — not just your marks — and meets you on a regular cadence. Alongside that, the Wellbeing Cell is there for confidential counselling whenever you want it. This guide covers working with your mentor, requesting a 1:1, your growth view, and how to reach the Wellbeing Cell — including exactly what stays private.",
  audiences: ['Student'],
  footer: '{{brand}} · Mentoring — student guide · v1',
  sections: [
    {
      id: 'what',
      num: '01',
      title: 'What it is',
      blocks: [
        {
          type: 'prose',
          lead: true,
          text: "Mentoring gives you one **mentor** who checks in on how your term is going and meets you regularly. It's a place to talk through academics, placements and whatever's getting in the way — not a report card.",
        },
        {
          type: 'prose',
          text: 'Separately, the **Wellbeing Cell** offers confidential counselling. You can be pointed to it by your mentor or go to it yourself, and what you share there stays there — covered in full lower down.',
        },
      ],
    },
    {
      id: 'mentor',
      num: '02',
      title: 'Your mentor',
      blocks: [
        { type: 'prose', text: 'Everything with your mentor sits behind a few tabs:' },
        {
          type: 'qtypes',
          items: [
            { name: 'Overview', desc: "Where things stand with you right now, and what's next." },
            {
              name: 'To-dos',
              desc: 'Tasks your mentor has set — mark them done or submit your work.',
            },
            {
              name: 'Meetings',
              desc: 'Upcoming and past 1:1s; acknowledge a time or ask to reschedule.',
            },
            {
              name: 'Growth',
              desc: "A supportive read on how you're progressing, placement readiness included.",
            },
            { name: 'Messages', desc: 'Your conversation with your mentor.' },
          ],
        },
        {
          type: 'callout',
          tone: 'success',
          text: "**Growth is a read, not a ranking.** The Growth tab is there to guide your next steps — it's never a score held up against your classmates.",
        },
      ],
    },
    {
      id: 'meeting',
      num: '03',
      title: 'Requesting a 1:1',
      blocks: [
        { type: 'prose', text: 'You can ask your mentor for a meeting in one of two ways:' },
        {
          type: 'miniGrid',
          items: [
            {
              title: 'Preferred window',
              body: 'Give a rough time that suits you, and your mentor suggests specific slots back.',
            },
            { title: 'Pick a slot', body: 'Choose directly from a time your mentor has offered.' },
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: "**Your mentor confirms the final time.** Until they do, the meeting shows as **Requested** under Upcoming — so don't treat a time as locked until it's confirmed. Don't see a slot that works? Switch to a preferred window and your mentor will suggest options.",
        },
      ],
    },
    {
      id: 'history',
      num: '04',
      title: 'If your mentor changes',
      blocks: [
        {
          type: 'prose',
          text: "Mentors can change over your time at college. When that happens your history isn't lost — the previous mentor stays on record with the date you were reassigned, and you can still look back over what came before.",
        },
      ],
    },
    {
      id: 'wellbeing',
      num: '05',
      title: 'The Wellbeing Cell — what stays private',
      blocks: [
        {
          type: 'prose',
          lead: true,
          text: "The Wellbeing Cell is confidential counselling, run separately from mentoring. Read this before you request a session — it's the promise the whole thing is built on.",
        },
        {
          type: 'callout',
          tone: 'warning',
          text: '**What you share with the Wellbeing Cell stays there.** Your mentor, HOD and department do not see your notes, your screening answers or anything discussed in a session. All they can see is that you were referred — never what was said.',
        },
        {
          type: 'bullets',
          items: [
            "Your **mentor can suggest** the Wellbeing Cell — but it's an invitation, entirely your call, and your mentor won't see anything you discuss.",
            'You can also **go to the Cell yourself**, without any referral.',
            '**Choosing a particular counsellor is fine** — and which one you pick is not shared with your assigned counsellor.',
          ],
        },
      ],
    },
    {
      id: 'request',
      num: '06',
      title: 'Requesting counselling',
      blocks: [
        { type: 'prose', text: 'A request takes four short steps:' },
        { type: 'lifecycle', stages: ['Request', 'Choose a slot', 'Check-in', 'Submit'] },
        {
          type: 'bullets',
          items: [
            "**Request** — what you'd like to talk about (academic pressure, stress, sleep, family, peers, mood and so on), anything you want the counsellor to know beforehand, how soon you'd like to be seen (**Routine / Soon / Priority**), and which counsellor.",
            "**Choose a slot** — slots belong to a counsellor, so if you switch counsellor you'll pick a slot again.",
            "**Check-in** — an optional PHQ-9 check (below). You can skip it; it won't hold up your request.",
            '**Submit** — a quick review, then send. It shows as **requested** until the counsellor confirms.',
          ],
        },
        { type: 'subhead', text: 'The PHQ-9 check-in' },
        {
          type: 'prose',
          text: 'This is a short **screening** — nine questions, each from "Not at all" to "Nearly every day." It\'s not a diagnosis, and your score isn\'t shown to you as a label or shared outside the Wellbeing Cell.',
        },
        {
          type: 'callout',
          tone: 'info',
          text: "**Support is always right there.** Tele-MANAS (14416 — free, 24×7) and the campus Wellbeing Cell's hours stay on screen while you do the check-in, so if you need to talk to someone now, you don't have to finish anything first.",
        },
      ],
    },
    {
      id: 'platform',
      num: '07',
      title: 'On mobile',
      blocks: [
        {
          type: 'prose',
          text: 'The student app runs the same flows on phone and web. On mobile, requesting a 1:1, rescheduling and the counselling flow all open as sheets that slide up from the bottom — the counselling request steps through Request · Slot · Check-in · Submit the same way.',
        },
      ],
    },
    {
      id: 'recipes',
      num: '08',
      title: 'Common tasks',
      blocks: [
        { type: 'prose', lead: true, text: 'A few quick walkthroughs.' },
        {
          type: 'recipe',
          title: 'Ask your mentor for a meeting',
          goal: 'meeting',
          steps: [
            'Open **Meetings** and choose **Request a 1:1**.',
            'Pick a **preferred window** or a specific **slot**.',
            'Send it — it shows as **Requested** until your mentor confirms the time.',
          ],
        },
        {
          type: 'recipe',
          title: 'Reach the Wellbeing Cell',
          goal: 'counselling',
          steps: [
            "Open **Request counselling** and say what it's about, how soon, and which counsellor.",
            'Pick a slot, then do or skip the **PHQ-9** check-in.',
            'Submit — it stays **requested** until the counsellor confirms.',
          ],
        },
      ],
    },
    {
      id: 'faq',
      num: '09',
      title: 'Tips & FAQs',
      blocks: [
        {
          type: 'faq',
          items: [
            {
              q: 'Will my mentor or college see what I talk about in counselling?',
              open: true,
              a: "No. **What you share with the Wellbeing Cell stays there** — your mentor, HOD and department don't see your notes, your screening answers or anything from a session. All they can see is that you were referred, never the content.",
            },
            {
              q: 'My mentor suggested the Wellbeing Cell — do I have to go?',
              a: "No. It's an **invitation**, entirely your choice. And your mentor won't see anything you discuss if you do go.",
            },
            {
              q: "What's the PHQ-9 check-in, and do I have to do it?",
              a: "It's a short **screening** — not a diagnosis — and it's **optional**; skipping it won't hold up your request. Your score isn't shown to you as a label or shared outside the Wellbeing Cell.",
            },
            {
              q: 'Can I choose my counsellor?',
              a: "Yes. You can pick whichever counsellor you prefer, and your choice isn't shared with your assigned counsellor.",
            },
            {
              q: 'I asked for a meeting time — is it booked?',
              a: 'Not yet. A 1:1 shows as **Requested** until your mentor confirms the final time. If no slot suits you, switch to a **preferred window** and your mentor will suggest options.',
            },
            {
              q: 'What happens to my mentoring history if I get a new mentor?',
              a: "It's kept. Your previous mentor stays on record with the reassignment date, and you can still look back over the earlier history.",
            },
          ],
        },
      ],
    },
  ],
};
