// The recording-flow state machine — a faithful port of the prototype's imperative
// `S` state + its mutating helpers (freshState / beginRec / stopRec / finalizeTake /
// setupRecFor / pracStart…). Timers live in the screen; they dispatch these actions.
import type { Assessment, Take } from '../types';
import type { IconName } from './Icon';

export type CheckKey = 'speaker' | 'network' | 'lighting' | 'face';
export type CheckStatus = 'pending' | 'checking' | 'action' | 'pass' | 'fail';

export interface CheckDef {
  key: CheckKey;
  label: string;
  icon: IconName;
  desc: string;
  ok: string;
}

/** The four readiness checks, verbatim from the prototype's CHECKS. */
export const CHECKS: CheckDef[] = [
  {
    key: 'speaker',
    label: 'Speaker',
    icon: 'bell',
    desc: 'Play the test sound to confirm…',
    ok: 'Sound confirmed',
  },
  {
    key: 'network',
    label: 'Network',
    icon: 'zap',
    desc: 'Measuring connection speed…',
    ok: 'Connection stable',
  },
  {
    key: 'lighting',
    label: 'Lighting',
    icon: 'sparkles',
    desc: 'Analysing brightness…',
    ok: 'Lighting looks good',
  },
  {
    key: 'face',
    label: 'Face centred',
    icon: 'user',
    desc: 'Looking for your face…',
    ok: 'Face detected & centred',
  },
];

/** What we know about one take's video file. Held OUTSIDE the `takes` array because the take
 *  row is appended by the save-progress tick, which races with VisionCamera's async
 *  `onRecordingFinished` — a map keyed by identity merges in whichever order they arrive. */
export interface TakeMedia {
  /** The recorded file on disk (`file://…`), available as soon as the camera stops. */
  localUri?: string;
  /** True once the S3 upload AND submitQuestion have both succeeded for this take. */
  uploaded?: boolean;
}

/** Key for `FlowState.media` — question index + the take's 1-based attempt number. */
export const mediaKey = (qIdx: number, attemptNumber: number): string => `${qIdx}:${attemptNumber}`;

export type FlowView = 'instructions' | 'check' | 'record' | 'done';
export type PracStage = 'idle' | 'recording' | 'playing' | 'recorded';
export type RecStage = 'prep' | 'recording' | 'saving' | 'review';
export type SheetKey = 'submit' | 'end' | 'qnav';

interface Cfg {
  prepSec: number;
  maxRecordSec: number;
  minRecordSec: number;
  maxAttempts: number;
  n: number;
}

export interface FlowState {
  cfg: Cfg;
  view: FlowView;
  agreed: boolean;
  practice: { stage: PracStage; elapsed: number; playPct: number };
  testDone: boolean;
  idx: number;
  takes: Take[][];
  chosen: number[];
  media: Record<string, TakeMedia>;
  rec: { stage: RecStage; prepLeft: number; elapsed: number; savePct: number };
  fs: boolean;
  qpeek: boolean;
  submitOpen: boolean;
  endOpen: boolean;
  qnavOpen: boolean;
  checks: Record<CheckKey, CheckStatus>;
  checkRunning: boolean;
  speakerPlaying: boolean;
}

const allPending = (): Record<CheckKey, CheckStatus> =>
  CHECKS.reduce((acc, c) => ({ ...acc, [c.key]: 'pending' }), {} as Record<CheckKey, CheckStatus>);
const allPass = (): Record<CheckKey, CheckStatus> =>
  CHECKS.reduce((acc, c) => ({ ...acc, [c.key]: 'pass' }), {} as Record<CheckKey, CheckStatus>);

/** setupRecFor(i) — a fresh prep clock, or straight to review if takes already exist. Takes
 *  `takes`/`cfg` directly (not the whole FlowState) so initFlow can call it too, before there's
 *  a FlowState yet to read from. */
const recFor = (takes: Take[][], cfg: Cfg, i: number): FlowState['rec'] =>
  (takes[i]?.length ?? 0) > 0
    ? { stage: 'review', prepLeft: 0, elapsed: 0, savePct: 100 }
    : { stage: 'prep', prepLeft: cfg.prepSec, elapsed: 0, savePct: 0 };

/** freshState() — build the initial flow state for an assessment. `resumeAt` (from
 *  getTest.resume_test) skips straight to Record at that question — Instructions/System
 *  Check were already done in the prior session, so re-showing them would be pure friction.
 *  Each question's own priorTakes/priorSelectedIndex (from getTest.recordings[]) seed `takes`/
 *  `chosen`, so a resumed question lands on 'review' with its real prior takes, not a blank
 *  'prep' as if nothing had been recorded. */
export const initFlow = (a: Assessment): FlowState => {
  const idx = a.resumeAt ?? 0;
  const resuming = a.resumeAt != null;
  const cfg: Cfg = {
    prepSec: a.prepSec,
    maxRecordSec: a.maxRecordSec,
    minRecordSec: a.minRecordSec,
    maxAttempts: a.maxAttempts,
    n: a.questions.length,
  };
  const takes = a.questions.map((q) => q.priorTakes ?? []);
  const chosen = a.questions.map((q) => q.priorSelectedIndex ?? -1);
  return {
    cfg,
    view: resuming ? 'record' : 'instructions',
    agreed: resuming,
    practice: { stage: 'idle', elapsed: 0, playPct: 0 },
    testDone: resuming,
    idx,
    takes,
    chosen,
    media: {},
    rec: recFor(takes, cfg, idx),
    fs: false,
    qpeek: false,
    submitOpen: false,
    endOpen: false,
    qnavOpen: false,
    checks: resuming ? allPass() : allPending(),
    checkRunning: false,
    speakerPlaying: false,
  };
};

export type FlowAction =
  | { type: 'setAgreed'; v: boolean }
  | { type: 'setView'; v: FlowView }
  | { type: 'setCheck'; key: CheckKey; status: CheckStatus }
  | { type: 'resetChecks' }
  | { type: 'checkRunning'; v: boolean }
  | { type: 'speakerPlaying'; v: boolean }
  | { type: 'pracStart' }
  | { type: 'pracTick' }
  | { type: 'pracStop' }
  | { type: 'pracPlay' }
  | { type: 'pracPlayTick'; inc: number }
  | { type: 'pracAgain' }
  | { type: 'startAssessment' }
  | { type: 'recBegin' }
  | { type: 'recPrepTick' }
  | { type: 'recRecTick' }
  | { type: 'recStop' }
  | { type: 'recSaveTick' }
  | { type: 'goQuestion'; idx: number }
  | { type: 'nextQuestion' }
  | { type: 'choose'; take: number }
  | { type: 'takeRecorded'; qIdx: number; attemptNumber: number; localUri: string }
  | { type: 'takeUploaded'; qIdx: number; attemptNumber: number }
  | { type: 'setFs'; v: boolean }
  | { type: 'setQpeek'; v: boolean }
  | { type: 'setSheet'; which: SheetKey; v: boolean }
  | { type: 'restart'; assessment: Assessment };

export const flowReducer = (s: FlowState, a: FlowAction): FlowState => {
  switch (a.type) {
    case 'setAgreed':
      return { ...s, agreed: a.v };
    case 'setView':
      return {
        ...s,
        view: a.v,
        fs: false,
        qpeek: false,
        submitOpen: false,
        endOpen: false,
        qnavOpen: false,
      };
    case 'setCheck':
      return { ...s, checks: { ...s.checks, [a.key]: a.status } };
    case 'resetChecks':
      return { ...s, checks: allPending(), checkRunning: true };
    case 'checkRunning':
      return { ...s, checkRunning: a.v };
    case 'speakerPlaying':
      return { ...s, speakerPlaying: a.v };
    case 'pracStart':
      return { ...s, practice: { stage: 'recording', elapsed: 0, playPct: 0 } };
    case 'pracTick': {
      const elapsed = s.practice.elapsed + 1;
      if (elapsed >= 20)
        return {
          ...s,
          testDone: true,
          practice: { ...s.practice, stage: 'recorded', elapsed: 20 },
        };
      return { ...s, practice: { ...s.practice, elapsed } };
    }
    case 'pracStop':
      return { ...s, testDone: true, practice: { ...s.practice, stage: 'recorded' } };
    case 'pracPlay':
      return { ...s, practice: { ...s.practice, stage: 'playing', playPct: 0 } };
    case 'pracPlayTick': {
      const playPct = Math.min(100, s.practice.playPct + a.inc);
      if (playPct >= 100)
        return { ...s, practice: { ...s.practice, stage: 'recorded', playPct: 100 } };
      return { ...s, practice: { ...s.practice, playPct } };
    }
    case 'pracAgain':
      return { ...s, practice: { stage: 'idle', elapsed: 0, playPct: 0 } };
    case 'startAssessment':
      return {
        ...s,
        view: 'record',
        idx: 0,
        rec: recFor(s.takes, s.cfg, 0),
        fs: false,
        qpeek: false,
      };
    case 'recBegin':
      return { ...s, rec: { ...s.rec, stage: 'recording', elapsed: 0 } };
    case 'recPrepTick': {
      const prepLeft = s.rec.prepLeft - 1;
      if (prepLeft <= 0)
        return { ...s, rec: { ...s.rec, stage: 'recording', prepLeft: 0, elapsed: 0 } };
      return { ...s, rec: { ...s.rec, prepLeft } };
    }
    case 'recRecTick': {
      const elapsed = s.rec.elapsed + 1;
      if (elapsed >= s.cfg.maxRecordSec)
        return { ...s, rec: { ...s.rec, stage: 'saving', elapsed, savePct: 0 } };
      return { ...s, rec: { ...s.rec, elapsed } };
    }
    case 'recStop':
      if (s.rec.elapsed < s.cfg.minRecordSec) return s;
      return { ...s, rec: { ...s.rec, stage: 'saving', savePct: 0 } };
    case 'recSaveTick': {
      // Ignore a tick that arrives after the take was already finalized. The 170ms interval is
      // cleared when the stage flips to 'review', but a tick already in flight still lands —
      // and without this guard it appended ANOTHER take each time (savePct is clamped at 100,
      // so the `< 100` check below can never catch it). That silently burned retake attempts:
      // one recording could count as two or three.
      if (s.rec.stage !== 'saving') return s;
      const savePct = Math.min(100, s.rec.savePct + 20);
      if (savePct < 100) return { ...s, rec: { ...s.rec, savePct } };
      // finalizeTake
      const dur = s.rec.elapsed || s.cfg.maxRecordSec;
      const takes = s.takes.map((t, i) => (i === s.idx ? [...t, { dur }] : t));
      const newLen = (s.takes[s.idx]?.length ?? 0) + 1;
      const chosen = s.chosen.map((c, i) => (i === s.idx ? newLen - 1 : c));
      return { ...s, takes, chosen, rec: { ...s.rec, stage: 'review', savePct: 100 } };
    }
    case 'goQuestion':
      return { ...s, idx: a.idx, rec: recFor(s.takes, s.cfg, a.idx), qpeek: false };
    case 'nextQuestion': {
      const idx = s.idx + 1;
      return { ...s, idx, rec: recFor(s.takes, s.cfg, idx), qpeek: false };
    }
    case 'takeRecorded': {
      const k = mediaKey(a.qIdx, a.attemptNumber);
      return { ...s, media: { ...s.media, [k]: { ...s.media[k], localUri: a.localUri } } };
    }
    case 'takeUploaded': {
      const k = mediaKey(a.qIdx, a.attemptNumber);
      return { ...s, media: { ...s.media, [k]: { ...s.media[k], uploaded: true } } };
    }
    case 'choose':
      return { ...s, chosen: s.chosen.map((c, i) => (i === s.idx ? a.take : c)) };
    case 'setFs':
      return { ...s, fs: a.v, ...(a.v ? {} : { qpeek: false }) };
    case 'setQpeek':
      return { ...s, qpeek: a.v };
    case 'setSheet':
      return {
        ...s,
        submitOpen: a.which === 'submit' ? a.v : s.submitOpen,
        endOpen: a.which === 'end' ? a.v : s.endOpen,
        qnavOpen: a.which === 'qnav' ? a.v : s.qnavOpen,
      };
    case 'restart':
      return initFlow(a.assessment);
    default:
      return s;
  }
};

export const answeredCount = (s: FlowState): number => s.chosen.filter((c) => c >= 0).length;
export const attempts = (s: FlowState, i: number): number => s.takes[i]?.length ?? 0;

/** mm:ss — the prototype's `mmss`. */
export const mmss = (sec: number): string =>
  `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(Math.round(sec) % 60).padStart(2, '0')}`;
