// studentProctoredAssessments.ts — Student › Proctored Assessments guide.
import type { GuideDoc } from '../types';

export const studentProctoredAssessmentsGuide: GuideDoc = {
  eyebrow: '{{brand}} · Student',
  title: 'Proctored Assessments',
  standfirst:
    "Some assessments — objective, coding, subjective, video, any type — run in a proctored, full-screen mode that monitors how you take them. Your activity is watched and logged, repeated violations can auto-submit your attempt, and everything is reported for review. This is what's checked, what to do before you start, and the rules on outside help.",
  audiences: ['Student'],
  footer: '{{brand}} · Proctored Assessments — student guide · v1',
  sections: [
    {
      id: 'what',
      num: '01',
      title: 'What a proctored assessment is',
      blocks: [
        {
          type: 'prose',
          lead: true,
          text: 'A proctored assessment is any exam — **objective, coding, subjective, video or otherwise** — that runs in a **monitored, full-screen** mode. The point is fairness: everyone sits the same exam under the same conditions.',
        },
        {
          type: 'prose',
          text: "While it's running, certain actions are **watched and logged**. Minor ones just get a warning; repeated ones **flag your attempt and submit it**. All of it is recorded and reported. None of this is meant to catch you out — it's to keep the exam honest — but you should know exactly how it works before you begin.",
        },
      ],
    },
    {
      id: 'before',
      num: '02',
      title: 'Before you start — be ready',
      blocks: [
        {
          type: 'prose',
          lead: true,
          text: "Most problems in a proctored exam are avoidable. Sort these out **before** the timer starts, because once it's running, an interruption can cost you a warning:",
        },
        {
          type: 'bullets',
          items: [
            '**Get on a stable internet connection** — ideally wired or a strong signal. Your answers save automatically, but a drop is still disruptive.',
            '**Turn on Do Not Disturb** — a single notification pop-up can pull focus out of the exam window, which is logged as a violation.',
            '**Silence and close notification sources** — chat, email and social apps that push alerts.',
            '**Close other tabs, windows and apps** — anything that could steal focus or tempt you to switch away.',
            '**Put your phone on silent and out of reach.**',
            "**Be ready for full screen** — the exam runs full screen; don't exit it once you're in.",
            '**Find a quiet, private spot** — no interruptions, and no one else in frame if a camera is used.',
            "**Charge your device or plug it in** — don't risk it dying mid-exam.",
            '**Allow camera and microphone** if the exam asks for them.',
            '**Use a supported browser** and close screen recorders or download managers.',
            "**Log in early** and read the instructions before you begin — don't start the timer until you're set.",
            "**Don't plan to refresh or hit back** — treat the exam window as the only place you'll be.",
          ],
        },
      ],
    },
    {
      id: 'monitored',
      num: '03',
      title: "What's monitored",
      blocks: [
        { type: 'prose', text: 'While the exam is live, these actions are detected and logged:' },
        {
          type: 'bullets',
          items: [
            '**Switching tabs or minimising** the exam window.',
            '**The window losing focus** — clicking away to another app.',
            '**Exiting full screen.**',
            '**Copying** — disabled during the exam.',
            '**Pasting** — disabled during the exam.',
            '**Right-click** — disabled.',
            '**Restricted keyboard shortcuts** — copy, paste, print, view-source and save are blocked.',
            '**Screenshot attempts** — screen captures are blocked and recorded.',
            "**Network disconnects** — logged, though these aren't treated as cheating (see below).",
          ],
        },
      ],
    },
    {
      id: 'warnings',
      num: '04',
      title: 'Warnings & auto-submission',
      blocks: [
        {
          type: 'prose',
          text: "The system doesn't end your exam at the first slip — but it escalates, and it doesn't take many:",
        },
        {
          type: 'bullets',
          items: [
            'Each flagged action is **logged** and shows you an on-screen **warning**.',
            "You get up to **three warnings** — each one tells you it's been recorded.",
            'On the **fourth violation**, your attempt is **flagged for malpractice review and automatically submitted** — the exam ends there.',
          ],
        },
        {
          type: 'callout',
          tone: 'warning',
          text: "**Treat the first warning as your only warning.** The count is cumulative across the whole exam, and the fourth one ends it — so once you've seen a warning, be extra careful not to trigger another.",
        },
        {
          type: 'callout',
          tone: 'info',
          text: "**A network drop is not a violation.** If your connection fails, your answers are saved locally and **sync automatically when you reconnect** — so a genuine outage won't be treated as cheating. Just get back online and carry on.",
        },
      ],
    },
    {
      id: 'ai',
      num: '05',
      title: 'AI help & plagiarism — not allowed',
      blocks: [
        {
          type: 'prose',
          lead: true,
          text: 'A proctored assessment must be **your own work, done on your own**. That means:',
        },
        {
          type: 'bullets',
          items: [
            '**No external AI tools or assistants** — you may not use any AI helper to answer, generate code, or write for you during the exam.',
            '**No copying from outside** — pasting from other sources is blocked, and attempts are flagged.',
            '**No help from other people** — no messaging, no second device, no one else answering for you.',
            "**No lifting others' work** — submissions are checked for **originality**, and originality is part of how work is judged.",
          ],
        },
        {
          type: 'callout',
          tone: 'danger',
          text: "**AI-assisted or plagiarised work is treated as malpractice.** If a submission shows signs of outside AI help, copied content, or matched work, it's flagged and reported for review — the same as any other violation. When in doubt, keep it entirely your own.",
        },
      ],
    },
    {
      id: 'reported',
      num: '06',
      title: "How it's recorded & reported",
      blocks: [
        { type: 'prose', text: 'Assume everything you do in the exam window is on the record:' },
        {
          type: 'bullets',
          items: [
            '**Every event is logged** with a timestamp and a severity — building a complete record of your session.',
            '**A flagged attempt is submitted and sent for malpractice review** by your faculty and the institution.',
            '**Originality and integrity are reviewed** as part of finalising results.',
            'Nothing here is hidden from you — the same warnings you see are what gets reported to the concerned authorities.',
          ],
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
          title: 'Set yourself up before an exam',
          goal: 'prepare',
          steps: [
            'Get on a **stable connection**, turn on **Do Not Disturb**, and close other apps and tabs.',
            'Silence your phone, plug in, and settle somewhere quiet.',
            '**Log in early**, read the instructions, then start.',
          ],
        },
        {
          type: 'recipe',
          title: 'If your network drops',
          goal: 'network',
          steps: [
            "Don't panic — your answers are **saved locally**.",
            'Reconnect to the internet.',
            'Your work **syncs automatically**; carry on.',
          ],
        },
        {
          type: 'recipe',
          title: 'Stay clear of a malpractice flag',
          goal: 'safe',
          steps: [
            "Stay in the exam window — don't switch tabs or exit full screen.",
            "Don't copy, paste, or use any outside help or AI.",
            'If you see a warning, stop and be careful — the fourth ends the exam.',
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
              q: 'Which assessments are proctored?',
              open: true,
              a: "Any type can be — objective, coding, subjective, video and more. When an assessment is proctored it runs full-screen and monitored, and you'll be told before you start.",
            },
            {
              q: 'What exactly gets me flagged?',
              a: 'Switching tabs or apps, minimising, losing focus, exiting full screen, copying/pasting, right-click, blocked shortcuts, and screenshot attempts. Each is logged; four violations flag your attempt and auto-submit it.',
            },
            {
              q: 'What happens on the fourth violation?',
              a: 'Your attempt is flagged for **malpractice review** and **automatically submitted** — the exam ends. The first three are warnings; the fourth is not.',
            },
            {
              q: 'Will a network drop end my exam?',
              a: "No. A disconnect isn't treated as cheating — your answers save locally and sync when you reconnect. Get back online and continue.",
            },
            {
              q: 'Can I use AI or look something up?',
              a: 'No. No external AI tools, no copying from other sources, and no help from others. Submissions are checked for originality, and anything AI-assisted or plagiarised is flagged and reported.',
            },
            {
              q: 'Who sees the proctoring report?',
              a: 'Every event is logged and a flagged attempt goes to your faculty and institution for malpractice review. Assume anything you do in the exam window is recorded and visible.',
            },
          ],
        },
      ],
    },
  ],
};
