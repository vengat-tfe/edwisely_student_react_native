// Domain model for the videoassessment module — mirrors the prototype's `VID`
// object 1:1 (see services/videoassessmentApi.ts) + the navigation param list.

/** The four AI-insight categories (drive the colored left-border + label). */
export type InsightType = 'strength' | 'correlation' | 'gap' | 'pattern';

/** One timestamped AI insight on a video answer. */
export interface Insight {
  /** Timestamp label, e.g. "00:02". */
  at: string;
  type: InsightType;
  text: string;
}

/** One concept-pacing bar (label + seconds spent). */
export interface PacingSeg {
  l: string;
  s: number;
}

/** Evaluation breakdown for a question's answer. */
export interface QuestionEval {
  content: number;
  coherence: number;
}

/** One video-assessment question, with its (simulated) answer + AI analysis. */
export interface Question {
  /** Display id, e.g. "Q:01". */
  id: string;
  /** Real backend question id (for the record/submit/AI-eval calls). Absent in fake data. */
  qid?: number;
  /** Bloom's level, e.g. "Create". */
  level: string;
  /** Difficulty label, e.g. "Hard". */
  diff: string;
  topics: string[];
  marks: number;
  /** Scored marks (results). */
  score: number;
  /** Answer duration in seconds. */
  dur: number;
  /** The question prompt. */
  q: string;
  /** Short prep tip. */
  tip: string;
  /** Per-question instructions (may contain **bold** markdown). */
  instructions: string[];
  eval: QuestionEval;
  summary: string;
  transcript: string[];
  /** The recorded answer's playable URL (results only — absent from the take flow). */
  videoUrl?: string;
  /** Per-segment confidence 0..1 (drives the confidence-arc chart). */
  confidence: number[];
  insights: Insight[];
  pacing: PacingSeg[];
  pacingNote: string;
  /** [label, value/10] pairs for the delivery radar chart. */
  delivery: [string, number][];
  vocab: string[];
  strengths: string[];
  improve: string[];
  /** Prior takes for THIS question, from getTest.questions[].recordings[] — used to seed
   *  FlowState.takes on resume (absent for a demo/fake question, or a question with none yet). */
  priorTakes?: Take[];
  /** Index into priorTakes that was is_selected — seeds FlowState.chosen on resume. */
  priorSelectedIndex?: number;
}

/** The whole video assessment (header meta + config + questions). */
export interface Assessment {
  title: string;
  course: string;
  code: string;
  section: string;
  totalMarks: number;
  /** Total scored marks (results). */
  scored: number;
  /** Preparation seconds per question. */
  prepSec: number;
  /** Max recording seconds per take. */
  maxRecordSec: number;
  /** Min recording seconds before a take can be stopped. */
  minRecordSec: number;
  /** Max takes per question. */
  maxAttempts: number;
  /** Generic "How this works" steps (fixed set — the API has no such list). */
  instructions: string[];
  /** Faculty-authored description; shown in its own "Description" card (empty ⇒ hidden). */
  description: string;
  questions: Question[];
  /** event_code → proctoring_event_id (from getTest.proctoring_events), for recordProctorAction.
   *  Absent in fake data / results. */
  proctoringEvents?: Record<string, number>;
  /** Malpractice thresholds from getTest.restrictive_config — absent in fake data / results.
   *  `enabled: false` (or absent) means no limit enforcement for this test. */
  restrictiveConfig?: {
    enabled: boolean;
    tabSwitchLimit: number;
    multiFaceLimit: number;
    currentViolations: { tabSwitches: number; multiFace: number };
  };
  /** Overall test time budget, in MINUTES (getTest.timelimit/remaining_test_duration — the
   *  doc labels timelimit "(min)" explicitly). Absent in fake data / results. */
  timeLimitMin?: number;
  remainingMin?: number;
  /** ISO timestamp — the test is inaccessible past this regardless of remainingMin. */
  expiryAt?: string;
  /** getTest.resume_test → which question index to land on directly (skipping
   *  Instructions/System Check). `null`/absent = fresh start at Instructions. Prior takes ARE
   *  reconstructed — see Question.priorTakes/priorSelectedIndex, seeded from each question's
   *  own getTest.recordings[]. */
  resumeAt?: number | null;
  /** getTest.proctoring — session-lock flags. lock_tab drives ExamSessionGuard's kiosk
   *  lockdown (screen-pinning / Guided Access) via react-native-exam-guard — see
   *  AssessmentFlowScreen's `beginAssessment`/`<ExamSessionGuard>` wiring. cameraRequired
   *  gates the face system-check + the periodic identity-photo capture (Open book has none
   *  of that) — it does NOT affect the answer-recording camera, which every video question
   *  needs regardless of proctoring level. */
  proctoring?: {
    cameraRequired: boolean;
    forceFullscreen: boolean;
    disableCopyPaste: boolean;
    lockTab: boolean;
  };
}

/** A single recorded take. `videoUrl` is only set for a take restored from the backend
 *  (getTest.recordings[]) — a take recorded THIS session has none (playback stays simulated,
 *  same as the rest of the take-flow's review stage). */
export interface Take {
  dur: number;
  videoUrl?: string | null;
}

export type VideoassessmentStackParamList = {
  /** The recording flow: instructions → system check → record → submitted.
   *  `testId` (the activity's id) drives the real getTest; absent → design-only demo. */
  VideoAssessmentFlow: { testId?: number } | undefined;
  /** Results overview (per-question score rows). */
  VideoAssessmentResults: { testId?: number } | undefined;
  /** One question's result detail (video response + AI insights). */
  VideoAssessmentResultQ: { index: number; testId?: number };
};
