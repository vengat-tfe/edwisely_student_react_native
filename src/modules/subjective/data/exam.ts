// FAKE subjective-exam dataset — transcribed 1:1 from the prototype, now ALSO the
// fallback/overlay base for live API data (see mapApiToExam at the bottom).
import type { ViolationType } from 'react-native-exam-guard';

import type {
  AnswerMode,
  ApiSubjectiveTest,
  Exam,
  ExamSection,
  ProctorEventCode,
  Question,
  SubjectiveConfig,
} from '../types';

/** Maps the two LEGACY semantic actions to their proctoring_events `event_code`, used to resolve
 *  the REQUIRED proctor_event_id. These two keep their own `action` string (tab_switch /
 *  full_screen) so the backend's cumulative-count bookkeeping (which drives the tab-switch
 *  threshold) is unchanged. Every OTHER event is reported under its catalog code directly (see
 *  VIOLATION_EVENT + the lifecycle reports in SubjectiveScreen). */
export const PROCTOR_EVENT_CODE: Record<'tab_switch' | 'full_screen', ProctorEventCode> = {
  tab_switch: 'tabHidden',
  full_screen: 'fullscreenExited',
};

/** exam-guard SDK violation → proctoring_events catalog code for recordProctorAction. Mirrors the
 *  objective module's VIOLATION_PROCTOR so nothing the SDK detects is silently dropped. The
 *  "left the exam" family (APP_BACKGROUNDED) and SPLIT_SCREEN_DETECTED are handled specially in
 *  the screen (tab_switch / full_screen) and so are intentionally ABSENT here. Detections with no
 *  dedicated catalog code fall back to `warningIssued` (faculty still sees them in the log). A
 *  code the test's catalog doesn't contain is skipped by the reporter (an unknown id would 400). */
export const VIOLATION_EVENT: Partial<Record<ViolationType, ProctorEventCode>> = {
  // navigation / capture / display — dedicated catalog codes
  BACK_BUTTON_PRESSED: 'navigationAttempted',
  SCREENSHOT_TAKEN: 'screenCaptureAttempted',
  SCREEN_RECORD_STARTED: 'screenCaptureAttempted',
  SCREEN_MIRROR_DETECTED: 'screenCaptureAttempted',
  SCREEN_SHARING_DETECTED: 'screenCaptureAttempted',
  EXTERNAL_DISPLAY_DETECTED: 'multiMonitorDetected',
  WIFI_DISABLED_DURING_EXAM: 'networkDisconnected',
  // device integrity / environment — no dedicated code → warningIssued
  SUSPICIOUS_APP_FOREGROUND: 'warningIssued',
  AI_APP_DETECTED: 'warningIssued',
  AI_API_CALL_DETECTED: 'warningIssued',
  AI_CLIPBOARD_CONTENT: 'warningIssued',
  AI_ACCESSIBILITY_SERVICE: 'warningIssued',
  USB_DEBUG_ENABLED: 'warningIssued',
  ADB_CONNECTION_DETECTED: 'warningIssued',
  DEVELOPER_OPTIONS_ENABLED: 'warningIssued',
  MULTI_TOUCH_SUSPICIOUS: 'warningIssued',
  DEVICE_NOT_SECURE: 'warningIssued',
  VOICE_ASSISTANT_TRIGGERED: 'warningIssued',
  PHONE_CALL_DETECTED: 'warningIssued',
  OVERLAY_APP_DETECTED: 'warningIssued',
  VPN_DETECTED: 'warningIssued',
  BLUETOOTH_DEVICE_CONNECTED: 'warningIssued',
  PHYSICAL_KEYBOARD_DETECTED: 'warningIssued',
  MOCK_LOCATION_DETECTED: 'warningIssued',
  APP_CLONER_DETECTED: 'warningIssued',
  HOTSPOT_SHARING_DETECTED: 'warningIssued',
  EMULATOR_DETECTED: 'warningIssued',
  APP_INTEGRITY_COMPROMISED: 'warningIssued',
  VOIP_CALL_DETECTED: 'warningIssued',
};

/** Violation metadata with anything PRIVATE to the student stripped, for telemetry.
 *
 *  ⚠️ ClipboardGuard puts `contentPreview` — the first 100 characters of whatever is on the
 *  student's CLIPBOARD — into an AI_CLIPBOARD_CONTENT violation's metadata. That must never
 *  leave the device: it can hold a password, a message, anything they copied. The length and
 *  source are kept (that's what the detection is about); the text is dropped. (Mirrors the
 *  assessments module's safeViolationMeta — kept local so the modules stay independent.) */
export const safeViolationMeta = (
  meta?: Record<string, unknown>,
): Record<string, unknown> | undefined => {
  if (!meta || !('contentPreview' in meta)) return meta;
  const { contentPreview: _dropped, ...rest } = meta;
  return rest;
};

/** Canonical `extra_details` tokens for the reports that aren't an SDK violation (so they have
 *  no ViolationType name to send). A violation sends its ViolationType verbatim; these cover the
 *  rest. MATCHED SERVER-SIDE — keep the strings identical to the objective module's
 *  PROCTOR_DETAIL and to the backend's list; never append free text. */
export const PROCTOR_DETAIL = {
  // autoSubmitTriggered — WHY the attempt was submitted for the student.
  timerExpired: 'TIMER_EXPIRED',
  tabSwitchLimit: 'TAB_SWITCH_LIMIT',
  callAnswered: 'CALL_ANSWERED',
  facultyEnded: 'FACULTY_ENDED',
  // warningIssued — a proctoring permission revoked mid-exam (not a library violation).
  permissionRevokedDnd: 'PERMISSION_REVOKED_DND',
  permissionRevokedPhoneState: 'PERMISSION_REVOKED_PHONE_STATE',
} as const;
// Lockdown lost mid-exam sends the LockdownLostReason verbatim ('UNPINNED' / 'DEVICE_ADMIN_OFF'
// / 'GUIDED_ACCESS_OFF') — they're already canonical tokens and say exactly which of the three
// it was, which the catalog code alone can't (two of them share `warningIssued`).

type BaseQuestion = Omit<Question, 'score'>;

/** Per-question upload rules — STATIC (broader than the faculty one_go/bulk config).
 *  Shared by the attach UI (SubjectiveScreen) AND the instructions line so both always
 *  advertise the SAME formats/limits. */
export const PERQ_MAX_FILES = 3;
export const PERQ_MAX_SIZE_MB = 10;
// DOCX intentionally excluded — the backend rejects it at submission (see mapApiToExam note),
// so it must not be advertised in the instructions or offered/accepted by the per-question picker.
export const PERQ_FORMATS = ['PDF', 'PNG', 'JPG', 'JPEG'];

const BASE: BaseQuestion[] = [
  {
    part: 'A',
    topic: 'Scheduling',
    marks: 10,
    q: 'Explain the difference between preemptive and non-preemptive scheduling. Compute the average waiting time using SRTF and show the Gantt chart.',
    answer:
      'Preemptive scheduling lets a shorter / higher-priority job interrupt a running process; non-preemptive runs each job to completion. SRTF Gantt: P1(0–1), P2(1–5), P4(5–10), P1(10–17), P3(17–26). Average waiting time = 6.5 ms.',
    feedback:
      'Excellent — SRTF and the average waiting time are correct and the Gantt chart is clear.',
    strengths: ['Correct average waiting time', 'Clean, readable Gantt chart'],
    improve: ['Briefly justify each preemption point'],
    file: 'q1_srtf_gantt.pdf',
    fsize: '1.4',
  },
  {
    part: 'A',
    topic: 'Synchronisation',
    marks: 10,
    q: 'State the producer–consumer problem. Write a semaphore-based solution and prove it satisfies mutual exclusion and avoids deadlock.',
    answer:
      'Producer adds items to a bounded buffer, consumer removes them. Semaphores empty(=N), full(=0), binary mutex. Producer: wait(empty);wait(mutex);…signal(mutex);signal(full).',
    feedback: 'Good setup, but the deadlock-freedom argument is informal. Tighten the proof.',
    strengths: ['Correct use of wait(S)/signal(S)'],
    improve: ['State the buffer invariant', 'Argue no circular wait explicitly'],
    file: 'q2_producer_consumer.pdf',
    fsize: '0.9',
  },
  {
    part: 'B',
    topic: 'Memory',
    marks: 10,
    q: 'A system uses paging with 4 KB page size and 32-bit logical address space. Derive the number of pages, page-table size, and discuss multi-level paging.',
    answer:
      'Page size 4 KB = 2¹² B; 32-bit space → 2²⁰ pages. Table size = 2²⁰ × 4 B = 4 MB. Multi-level tables page the table itself, allocating only used portions.',
    feedback: 'Very good — derivation is correct and the multi-level discussion is sound.',
    strengths: ['All working shown', 'Correct page-table size'],
    improve: ['Quantify the multi-level savings'],
    file: 'q3_paging_derivation.jpg',
    fsize: '1.1',
  },
  {
    part: 'B',
    topic: 'Deadlock',
    marks: 10,
    q: "Describe the Banker's algorithm. For the given matrices, determine whether the system is in a safe state and give a safe sequence.",
    answer:
      "Banker's runs a safety check: Need = Max − Allocation, then repeatedly finds a process whose Need ≤ Available. System is safe with sequence ⟨P1, P3, P4, P0, P2⟩.",
    feedback: 'Correct safe state, but show more of the safe-sequence search.',
    strengths: ["Correct understanding of Banker's algorithm", 'Right final answer'],
    improve: ['Show the Need matrix', 'List the available vector at each step'],
    file: 'q4_bankers_safe_seq.jpg',
    fsize: '2.2',
  },
  {
    part: 'B',
    topic: 'File systems',
    marks: 10,
    q: 'Compare contiguous, linked, and indexed file allocation. Discuss trade-offs with a worked example for a 1 MB file with 4 KB blocks.',
    answer:
      'Contiguous gives fast access but external fragmentation. Linked removes fragmentation but slows random access. Indexed supports random access at metadata cost. 1 MB / 4 KB = 256 blocks → one index block.',
    feedback: 'Solid comparison; it needs a concrete worked example to score higher.',
    strengths: ['Clear contrast of the three methods'],
    improve: [
      'Add the 1 MB / 4 KB worked example',
      'Cover random-access cost of linked allocation',
    ],
    file: 'q5_file_allocation.pdf',
    fsize: '1.6',
  },
];

const SCORES5 = [9, 6, 9, 7, 6];
const TOPICS20 = [
  'Process states',
  'Scheduling',
  'Context switch',
  'Threads',
  'Semaphores',
  'Mutex & locks',
  'Monitors',
  'Deadlock',
  'Banker’s algo',
  'Paging',
  'Segmentation',
  'TLB & caching',
  'Page replacement',
  'Thrashing',
  'Virtual memory',
  'File allocation',
  'Directory structures',
  'Disk scheduling',
  'RAID levels',
  'I/O systems',
];
const SCORES20 = [5, 4, 5, 3, 5, 4, 2, 5, 4, 5, 3, 4, 5, 2, 4, 5, 3, 4, 5, 3];

export const buildExam = (count: 5 | 20): Exam => {
  const questions: Question[] =
    count === 5
      ? BASE.map((b, i) => ({ ...b, score: SCORES5[i] ?? 0 }))
      : Array.from({ length: 20 }).map((_, i) => {
          const b = BASE[i % 5] as BaseQuestion;
          return {
            ...b,
            part: i < 8 ? 'A' : 'B',
            topic: TOPICS20[i] ?? b.topic,
            marks: 5,
            score: SCORES20[i] ?? 0,
          };
        });
  const total = questions.reduce((sum, q) => sum + q.marks, 0);
  const scored = questions.reduce((sum, q) => sum + q.score, 0);
  const pct = Math.round((scored / total) * 100);
  const sections =
    count === 5
      ? [
          { n: 'Part A · Short answer', range: 'Q1–2', instructions: '' },
          { n: 'Part B · Long answer', range: 'Q3–5', instructions: '' },
        ]
      : [
          { n: 'Part A · Process & sync', range: 'Q1–8', instructions: '' },
          { n: 'Part B · Memory & I/O', range: 'Q9–20', instructions: '' },
        ];
  const grade = pct >= 80 ? 'A' : pct >= 70 ? 'A−' : pct >= 60 ? 'B+' : 'B';
  return {
    title: 'Operating Systems — Theory Assignment',
    course: 'Operating Systems',
    code: 'CS2006-A3',
    qCount: count,
    durationMin: count === 5 ? 90 : 150,
    totalMarks: total,
    scored,
    mode: 'perq',
    tabSwitchThreshold: 0,
    disableTabSwitch: false,
    disableCopyPaste: false,
    forceFullscreen: false,
    lockTab: false,
    openBook: false,
    monitored: true,
    resume: false,
    savedAnswerSheet: null,
    remainingSec: (count === 5 ? 90 : 150) * 60,
    proctorEventIds: {},
    upload: { maxFiles: 3, maxSizeMB: 10, formats: ['PDF', 'DOCX', 'PNG', 'JPG'] },
    sections,
    instructions: [
      `This is a subjective (descriptive) assessment with ${count} questions totalling ${total} marks.`,
      'You may upload one combined answer file for the whole paper, or answer question by question.',
      'Write clearly, show all derivations, and label diagrams. Handwritten answers may be scanned and attached.',
      'Accepted formats: PDF, DOCX, PNG, JPG. Up to 3 files, max 10 MB each.',
      'The test is full screen and monitored. Submit before the timer ends; late submissions are not accepted.',
    ],
    questions,
    graded: {
      by: 'Dr. S. Menon',
      on: '2 Jun 2026',
      grade,
      overall:
        'A strong, well-structured submission. Your scheduling and memory answers were excellent and clearly presented. To reach the top band, make your synchronisation proofs more rigorous and add a fully worked example in the file-systems comparison.',
      integrity: {
        warnings: 3,
        events: [
          { sev: 'warn', msg: 'Switched away from the test tab', at: '00:12:18' },
          { sev: 'warn', msg: 'Window lost focus for 22 seconds', at: '00:19:04' },
          { sev: 'info', msg: 'Network connection dropped briefly', at: '00:24:40' },
          { sev: 'danger', msg: 'Exited full screen during the test', at: '00:31:55' },
        ],
      },
    },
  };
};

/** Default config — detailed feedback, 5 questions, integrity on. */
export const DEFAULT_CONFIG: SubjectiveConfig = { count: 5, feedback: 'detailed', integ: 'on' };

/** Normalize the API's answer_url into a clean string[]. Accepts an array of URLs, a single
 *  URL, or null. The backend also stores MULTIPLE uploaded files joined by a run of backslashes
 *  in ONE string (e.g. `url1\\\\url2` in getStudentSubjectiveTestResults.questionnaire_answer_url),
 *  so every string is split on backslash runs — S3 / https URLs never contain a literal backslash,
 *  so this only ever separates joined files. Empties/non-strings are dropped. */
export const toUrlList = (v: string[] | string | null | undefined): string[] =>
  (Array.isArray(v) ? v : v == null ? [] : [v])
    .flatMap((u) => (typeof u === 'string' ? u.split(/\\+/) : []))
    .map((u) => u.trim())
    .filter((u) => u.length > 0);

/** Strip the simple <b> markers the prototype embeds in question text. */
export const stripTags = (html: string): string => html.replace(/<\/?[^>]+>/g, '');

/** Split a question's HTML body into plain text + inline image URLs. The text has
 *  all tags removed; image `src`s are extracted so they can render as <Image>.
 *  Spaces in URLs are percent-encoded (some S3 paths contain literal spaces). */
export const parseQuestion = (html: string): { text: string; images: string[] } => {
  const images: string[] = [];
  const re = /<img[^>]*?src=["']([^"']+)["']/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html ?? '')) !== null) {
    if (m[1]) images.push(m[1].trim().replace(/ /g, '%20'));
  }
  const text = stripTags(html ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  return { text, images };
};

/** A part's instructions: the API text when it has any (HTML tags stripped — the faculty editor
 *  may send markup). Empty / whitespace-only → '' and the UI renders nothing for that part —
 *  there is NO static fallback; only what the API sends is shown. */
export const partInstructionsOf = (raw?: string | null): string => parseQuestion(raw ?? '').text;

// ─────────────────────────────────────────────────────────────────────────────
// API → Exam adapter.
//
// ⚠️ THE ONE place that touches the getSubjectiveTest shape — see types.ts →
// ApiSubjectiveTest (confirmed from test_id 1772). The body is FLAT (no envelope).
// Strategy: start from buildExam() (so the graded/results screens keep working
// with fake data the test API doesn't return), then OVERLAY the real fields.
// Questions are ordered & grouped by the API's section order, and section ranges
// (Q1–4 / Q5–7) are computed from that order. Anything the API omits (upload
// rules, graded report) falls back to the prototype so the flow stays usable.
// ─────────────────────────────────────────────────────────────────────────────
export const mapApiToExam = (dto: ApiSubjectiveTest | null | undefined): Exam => {
  const data = dto ?? {};
  const apiQs = data.questions ?? [];
  const apiSecs = data.sections ?? [];
  // Match the closest fake template (5 vs 20) so the graded/results demo looks sensible.
  const base = buildExam(apiQs.length >= 20 ? 20 : 5);

  if (apiQs.length === 0) return base; // nothing usable yet → pure fallback

  // A guaranteed template (buildExam always returns ≥5 questions, but keep TS happy).
  const DEFAULT_Q: Question = {
    part: 'A',
    topic: '',
    marks: 0,
    q: '',
    answer: '',
    feedback: '',
    strengths: [],
    improve: [],
    file: '',
    fsize: '',
    score: 0,
  };

  // Order questions by their section's position (stable within a section, so the
  // API's intra-section order is preserved). Sections not listed sort last.
  const secPos = new Map<number, number>();
  // Each part's instructions by section id — shared by the Sections card AND every question of
  // that part (sections[].instructions; '' when empty → nothing shown).
  const secInstr = new Map<number, string>();
  apiSecs.forEach((s, i) => {
    if (s.id != null) {
      secPos.set(s.id, i);
      secInstr.set(s.id, partInstructionsOf(s.instructions));
    }
  });
  const ordered = apiQs
    .map((q, i) => ({ q, i }))
    .sort((a, b) => {
      const pa = secPos.get(a.q.section_id ?? -1) ?? apiSecs.length;
      const pb = secPos.get(b.q.section_id ?? -1) ?? apiSecs.length;
      return pa - pb || a.i - b.i; // keep original order within the same section
    })
    .map((x) => x.q);

  const questions: Question[] = ordered.map((aq, i) => {
    const tmpl = base.questions[i] ?? base.questions[base.questions.length - 1] ?? DEFAULT_Q;
    return {
      ...tmpl,
      id: aq.id,
      q: aq.name ?? tmpl.q,
      marks: aq.marks ?? tmpl.marks,
      topic: aq.section_name ?? aq.difficulty_level ?? tmpl.topic,
      part: aq.section_name ?? tmpl.part,
      savedAnswer: aq.answer ?? undefined,
      savedFileUrls: toUrlList(aq.answer_url),
      partInstructions: (aq.section_id != null ? secInstr.get(aq.section_id) : undefined) ?? '',
    };
  });

  // Section rows with ranges computed from the ordered question list.
  const sections: ExamSection[] =
    apiSecs.length > 0
      ? apiSecs.map((s) => {
          const nums = ordered.reduce<number[]>((acc, q, i) => {
            if (q.section_id === s.id) acc.push(i + 1);
            return acc;
          }, []);
          const first = nums[0];
          const last = nums[nums.length - 1];
          const range = first == null ? '' : first === last ? `Q${first}` : `Q${first}–${last}`;
          return { n: s.name ?? '', range, instructions: partInstructionsOf(s.instructions) };
        })
      : base.sections;

  const totalMarks = data.total_marks ?? questions.reduce((sum, q) => sum + q.marks, 0);
  // timelimit / remaining_test_duration are in SECONDS.
  const durationMin = data.timelimit ? Math.round(data.timelimit / 60) : base.durationMin;
  const remainingSec = data.remaining_test_duration ?? data.timelimit ?? base.remainingSec;
  // submission_mode 'one_go' → single combined upload; anything else → per-question.
  const mode: AnswerMode = data.submission_mode === 'one_go' ? 'bulk' : 'perq';
  const tabSwitchThreshold = data.proctoring_config?.tab_switch_threshold ?? 0;
  // Backend sends this as either `true` (boolean) or `1` (number) — accept both.
  const disableTabSwitch = Boolean(data.proctoring_config?.disable_tab_switch);
  // When set, copy/paste is blocked in the answer field (contextMenuHidden + paste guard).
  const disableCopyPaste = Boolean(data.proctoring_config?.disable_copy_paste);
  // Open-book mode is the authoritative "no proctoring" signal: NO kiosk, NO tab-switch
  // logging — regardless of whether the backend preset also set disable_tab_switch. Some
  // open-book presets leave the individual flags on, so gate on the mode itself.
  const openBook = (data.proctoring_config?.mode ?? '').toLowerCase() === 'open_book';
  // Force full screen → split-screen / multi-window is a violation. Also enforced natively
  // (resizeableActivity=false / UIRequiresFullScreen); this flag drives the in-app response.
  // Never for open book.
  const forceFullscreen = !openBook && Boolean(data.proctoring_config?.force_fullscreen);
  // Lock the app to the test (kiosk / screen-pin). Never for open book.
  const lockTab = !openBook && Boolean(data.proctoring_config?.lock_tab);
  // Canonical proctoring event catalog → { event_code: id } map. Resolved at runtime so
  // proctor_event_id (now REQUIRED by recordProctorAction) is never hardcoded. Empty when
  // the backend didn't send the catalog — the caller then skips the report.
  const proctorEventIds: Record<string, number> = {};
  (data.proctoring_events ?? []).forEach((e) => {
    if (e?.event_code && typeof e.id === 'number') proctorEventIds[e.event_code] = e.id;
  });
  // "monitored" == tab-switch/focus logging is active. Off when the backend disables tab
  // switching OR the test is open book (open book is unconditionally unmonitored — no kiosk,
  // no logging). Drives the instructions note + the guard's disableKiosk below.
  const monitored = !disableTabSwitch && !openBook;
  // Resume when the backend marks the attempt in-progress (resume_test) OR a
  // question already has a saved answer/file. Honoring resume_test keeps the
  // "Resume" label consistent with the activity wall, which uses the same flag.
  // one_go: the combined sheet already uploaded (new getSubjectiveTest fields). null for
  // per_question or when nothing is uploaded. The name falls back to the URL's file name.
  const sheetUrl = (data.answer_sheet_url ?? '').trim();
  const savedAnswerSheet: Exam['savedAnswerSheet'] =
    mode === 'bulk' && sheetUrl
      ? {
          url: sheetUrl,
          name:
            (data.answer_sheet_name ?? '').trim() ||
            (sheetUrl.split('?')[0] ?? '').split('/').pop() ||
            'Answer sheet',
          submittedAt: (data.answer_sheet_submitted_at ?? '').trim(),
        }
      : null;
  const resume =
    data.resume_test === 1 ||
    savedAnswerSheet != null ||
    questions.some((q) => Boolean(q.savedAnswer?.trim()) || (q.savedFileUrls?.length ?? 0) > 0);

  // Upload rules from the faculty config. formats MUST mirror what the backend
  // accepts on submit — so we use the API's list verbatim and fall back to PDF
  // only (NOT the broad prototype list) when it's absent, otherwise the UI would
  // advertise/allow types (e.g. DOCX) the backend then rejects at submission.
  // Normalised to bare extensions: the server may send ".pdf", " pdf" or "application/pdf",
  // which never matched the picked file's extension (a real PDF got "Only PDF files allowed").
  const apiFormats =
    data.one_go_formats
      ?.map((f) =>
        String(f)
          .trim()
          .toLowerCase()
          .replace(/^.*\//, '') // application/pdf → pdf
          .replace(/^\./, '')
          .toUpperCase(),
      )
      .filter(Boolean) ?? [];
  const upload = {
    maxFiles: data.max_files_allowed ?? base.upload.maxFiles,
    maxSizeMB: data.one_go_max_size_mb ?? base.upload.maxSizeMB,
    formats: apiFormats.length > 0 ? apiFormats : ['PDF'],
  };

  // The test API returns no instructions; keep the prototype guidance but fix the
  // first line (counts) and the upload line (point 4). Bulk uses the faculty one_go
  // rules; per-question uses the static PERQ_* rules — so the instructions list the
  // SAME formats the attach box shows inside the test (was "PDF or images" only).
  const uploadLine =
    mode === 'bulk'
      ? `Accepted formats: ${upload.formats.join(', ')}. ${
          upload.maxFiles === 1 ? '1 file' : `Up to ${upload.maxFiles} files`
        }, max ${upload.maxSizeMB} MB each.`
      : // Same wording as the web instructions (point 3). The attach box still lists the exact
        // extensions (PERQ_FORMATS) the picker validates against.
        `Accepted formats: PDF and all image types. Up to ${PERQ_MAX_FILES} files, max ${PERQ_MAX_SIZE_MB} MB each.`;
  // The mode line reflects the faculty-configured submission_mode (not a generic
  // "you may do either"), so students know exactly how they'll answer.
  const modeLine =
    mode === 'bulk'
      ? 'Answer on paper, then upload one combined file covering the whole paper at the end.'
      : 'Answer question by question — type your answer and/or attach a scan for each.';
  // The timing line drops the "full screen and monitored" claim for open-book
  // (unmonitored) assessments, keeping only the accurate deadline reminder.
  const timingLine = monitored
    ? base.instructions[4]
    : 'Submit before the timer ends; late submissions are not accepted.';
  const instructions = [
    `This is a subjective (descriptive) assessment with ${questions.length} questions totalling ${totalMarks} marks.`,
    modeLine,
    base.instructions[2],
    uploadLine,
    timingLine,
  ].filter((line): line is string => Boolean(line));

  return {
    ...base,
    title: data.name ?? base.title,
    course: data.subject_name ?? base.course,
    code: data.test_id != null ? `Test #${data.test_id}` : base.code,
    qCount: questions.length,
    durationMin,
    totalMarks,
    sections,
    questions,
    instructions,
    mode,
    tabSwitchThreshold,
    disableTabSwitch,
    disableCopyPaste,
    forceFullscreen,
    lockTab,
    openBook,
    monitored,
    resume,
    savedAnswerSheet,
    remainingSec,
    upload,
    proctorEventIds,
  };
};
