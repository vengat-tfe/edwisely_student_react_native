// 🔧 FAKE API — design-only module. The data below is the prototype's `VID` object
// transcribed 1:1; there is no backend yet. Each getter returns real domain types
// behind a short delay so the shared <Loader> shows. To go live later, swap ONLY
// the bodies of these getters for real `@core/api` calls — the return types and the
// call sites stay the same.
import type { Assessment, Question } from '../types';

const delay = <T>(value: T, ms = 400): Promise<T> =>
  new Promise((resolve) => setTimeout(() => resolve(value), ms));

const QUESTIONS: Question[] = [
  {
    id: 'Q:01',
    level: 'Create',
    diff: 'Hard',
    topics: ['Confidentiality', 'Engineering Ethics'],
    marks: 10,
    score: 9.35,
    dur: 48,
    q: "You are part of a team developing firmware for a smart home security system that collects video and audio data from users' homes. During testing, you discover that the system is sending some data to a third-party server without clear encryption or user consent. Your manager insists this is necessary for system performance analysis and tells you not to disclose this to customers to avoid losing trust and sales. How should you handle this situation considering your ethical duties about confidentiality and user privacy?",
    tip: 'Think aloud. Prioritise the ethical duty, then give concrete steps.',
    instructions: [
      "Address every part of the prompt: the privacy/consent breach, who you raise it with and in what order, and how you respond to your manager's pressure.",
      "Think aloud — narrate your reasoning, don't just state conclusions.",
      'Use the full preparation time to plan your structure before recording.',
      "There is no single correct answer; you're scored on the quality of your ethical reasoning and prioritisation.",
    ],
    eval: { content: 9.2, coherence: 9.5 },
    summary:
      'The speaker emphasises their professional duty to protect user privacy and ensure transparency, prioritising ethical responsibilities over silence. They identify the missing encryption and absent consent as the core issue, recommend raising it internally first, and escalating through legal or regulatory channels if it is not fixed.',
    transcript: [
      "The first thing I'd flag is that sending home video and audio to a third party without encryption or consent is a clear privacy and confidentiality breach.",
      "My duty is to the users and the public, not just to sales — so I can't stay silent.",
      "I'd raise it internally first, in writing, and push to secure the data and get proper consent.",
      'If the company refuses to fix it, escalating to legal, compliance, or the relevant regulator is the right next step.',
    ],
    confidence: [0.28, 0.24, 0.22, 0.26, 0.34, 0.5, 0.68, 0.72, 0.7, 0.74, 0.72, 0.73],
    insights: [
      {
        at: '00:02',
        type: 'strength',
        text: 'Early in the clip you quickly identify the privacy breach and the ethical duty to protect users. Your upright, calm posture supports credibility, but the lack of eye engagement slightly reduces immediate persuasive impact.',
      },
      {
        at: '00:17',
        type: 'strength',
        text: "When you discuss securing data and obtaining consent your delivery becomes more assertive, matching the content's technical urgency. That firmer presence helps sell the need for concrete fixes even though specific operational steps are missing.",
      },
      {
        at: '00:21',
        type: 'correlation',
        text: 'Your recommendation to escalate internally is paired with a steady, deliberate stance and increased confidence in tone, reinforcing that escalation is the correct next step. The alignment between content and delivery makes the advice feel actionable, despite lacking exact channels to contact.',
      },
      {
        at: '00:34',
        type: 'gap',
        text: 'When you move to external reporting and regulator escalation the content correctly raises the option, but you do not instruct to involve legal/compliance first or to preserve evidence. Visually you remain composed, yet that calmness masks the absence of crucial operational directions.',
      },
      {
        at: '00:46',
        type: 'pattern',
        text: 'Your conclusion emphasises professional integrity and public duty with consistent posture and reduced energy. This steady wrap-up underscores principled intent, but the overall pattern is high-level ethics without the procedural detail a listener would need to act.',
      },
    ],
    pacing: [
      { l: 'Safeguard public', s: 5 },
      { l: 'Report to regulator', s: 5 },
      { l: 'Refuse to conceal issue', s: 5 },
      { l: 'Secure handling & consent', s: 6 },
      { l: 'Legal & reputational', s: 7 },
      { l: 'Escalate internally', s: 5 },
      { l: 'Professional duty', s: 7 },
    ],
    pacingNote: 'concise and steady; covers key points but lacks operational detail',
    delivery: [
      ['Eye Contact', 4],
      ['Professionalism', 8],
      ['Energy', 5],
      ['Confidence', 6],
      ['Body Language', 6],
    ],
    vocab: [
      'encryption',
      'informed consent',
      'legal liability',
      'regulatory channels',
      'secure data handling',
    ],
    strengths: [
      'You correctly prioritised user privacy and transparency over management pressure, which directly addresses the ethical duty in the scenario.',
      'You proposed an appropriate escalation path: raising the issue internally first, then using legal or regulatory channels if the company refuses to fix it.',
    ],
    improve: [
      'Be even more explicit about encryption and immediate risk mitigation, such as pausing any data transfer until secure handling and consent are in place.',
      'To strengthen the ethical analysis, mention that customers should be informed directly, since withholding disclosure is part of the wrongdoing in the prompt.',
    ],
  },
  {
    id: 'Q:02',
    level: 'Understand',
    diff: 'Medium',
    topics: ['Professional Ethics', 'Integrity'],
    marks: 10,
    score: 9.5,
    dur: 41,
    q: "Define and explain the concept of 'conflicts of interest' in the engineering workplace. How can engineers identify and manage them while maintaining professional integrity?",
    tip: 'Define it clearly, then give a real example and how to manage it.',
    instructions: [
      'Start with a clear **definition**, then give a concrete workplace example.',
      'Explain how an engineer **identifies and manages** it — disclosure, recusal, and documentation.',
      'Tie your answer back to **professional integrity**.',
      'Speak in English throughout.',
    ],
    eval: { content: 9.6, coherence: 9.4 },
    summary:
      'The speaker gives a clear, accurate definition of a conflict of interest and distinguishes actual, potential and perceived conflicts. They illustrate with a supplier-gift example and stress disclosure and recusal as the main management tools, tying everything back to professional integrity.',
    transcript: [
      'A conflict of interest is when a personal interest could improperly influence your professional judgement.',
      'For example, accepting gifts from a supplier you also evaluate creates at least a perceived conflict.',
      "The key is to recognise it early, disclose it to the right people, and step back from decisions where you're compromised.",
      "Following your organisation's policy and documenting the disclosure protects both you and the public.",
    ],
    confidence: [0.5, 0.55, 0.62, 0.66, 0.7, 0.74, 0.76, 0.75, 0.78, 0.77, 0.79, 0.8],
    insights: [
      {
        at: '00:01',
        type: 'strength',
        text: 'You open with a precise, textbook-accurate definition and immediately frame it around professional judgement, which sets a confident, credible tone backed by steady eye contact.',
      },
      {
        at: '00:11',
        type: 'strength',
        text: 'Your supplier-gift example is concrete and well chosen; your delivery is warm and assured here, helping the example land.',
      },
      {
        at: '00:19',
        type: 'correlation',
        text: 'As you describe disclosure your pace slows and your emphasis rises, signalling that you see disclosure as the central mechanism — content and delivery reinforce each other well.',
      },
      {
        at: '00:30',
        type: 'gap',
        text: "You mention recusal but don't fully walk through a structured management process (identify → disclose → recuse → document). The delivery stays smooth, which slightly hides that the procedure is thin.",
      },
      {
        at: '00:41',
        type: 'pattern',
        text: 'A strong, principled close on integrity with consistent energy. The overall pattern is conceptually solid; adding one explicit policy/recusal step would make it complete.',
      },
    ],
    pacing: [
      { l: 'Define conflict', s: 6 },
      { l: 'Example: supplier gift', s: 7 },
      { l: 'Disclosure', s: 6 },
      { l: 'Recusal', s: 5 },
      { l: 'Organisational policy', s: 5 },
      { l: 'Professional integrity', s: 6 },
      { l: 'Management process', s: 7 },
    ],
    pacingNote: 'well structured and confident; management process could be more explicit',
    delivery: [
      ['Eye Contact', 6],
      ['Professionalism', 9],
      ['Energy', 6],
      ['Confidence', 7],
      ['Body Language', 7],
    ],
    vocab: ['disclosure', 'impartiality', 'recusal', 'gifts policy', 'fiduciary duty'],
    strengths: [
      'You gave a clear, accurate definition and distinguished perceived from actual conflicts, showing strong conceptual command.',
      'Your supplier-gift example was concrete and relevant, and you correctly identified disclosure as the primary safeguard.',
    ],
    improve: [
      'Lay out an explicit step-by-step management process: identify, disclose, recuse, and document the decision.',
      "Reference your organisation's conflict-of-interest policy as the formal mechanism that governs recusal.",
    ],
  },
];

const ASSESSMENT: Assessment = {
  title: 'Student Performance Analysis',
  course: 'Engineering Ethics',
  code: 'SUCS03',
  section: 'Dummy Section',
  totalMarks: 20,
  scored: 18.85,
  prepSec: 30,
  maxRecordSec: 120,
  minRecordSec: 10,
  maxAttempts: 3,
  instructions: [
    'This is a spoken video assessment. For each question you get preparation time, then you record your answer on camera.',
    "Use the full prep time or tap Start recording early when you're ready. Recordings can't be stopped before the minimum length.",
    'You can record up to 3 takes per question and choose which one to submit.',
    'Keep your face centred and well-lit, and speak in English throughout.',
    'The session is monitored — tab switches, focus loss and network drops are logged.',
  ],
  description: 'Answer each ethics scenario on camera, explaining your reasoning clearly.',
  questions: QUESTIONS,
};

/** GET the assessment (config + questions). Fake — see banner above. */
export const fetchAssessment = (): Promise<Assessment> => delay(ASSESSMENT);

/** GET the graded results (same shape; scored fields are populated). Fake. */
export const fetchResults = (): Promise<Assessment> => delay(ASSESSMENT);
