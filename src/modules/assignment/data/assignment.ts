// 🔧 FAKE DATA — transcribed from the prototype's BASE/buildAsg(4) (Detailed + integrity
// variant). No API yet; when the backend is ready, fetch this shape instead. Keep the
// function names/return types stable so the swap is one file.
import type { Assignment, AssignmentQuestion } from '../types';

// prototype BASE[] with SCORES4 = [8, 9, 7, 6] folded in as `score`.
const QUESTIONS: AssignmentQuestion[] = [
  {
    topic: 'Functional dependencies',
    marks: 10,
    score: 8,
    q: 'Given the relation <b>R(A,B,C,D,E)</b> with FDs A→BC, C→D, B→E, find the <b>candidate key(s)</b> and the <b>closure</b> A⁺. Show each step.',
    answer:
      'From A→BC, C→D, B→E: A⁺ = {A} → add B,C → add D → add E. So A⁺ = {A,B,C,D,E} = all attributes, hence A is the only candidate key.',
    feedback: 'Correct candidate key and closure with each step shown — well done.',
    strengths: ['Correct candidate key', 'Closure built step by step'],
    improve: ['Name the FD used at each step'],
    file: 'a4_q1_closure.pdf',
    fsize: '0.8',
  },
  {
    topic: '1NF → 2NF',
    marks: 10,
    score: 9,
    q: 'Explain <b>partial dependency</b> with an example. Decompose the given un-normalized table into <b>2NF</b>, listing the resulting relations and their keys.',
    answer:
      'A partial dependency is when a non-prime attribute depends on part of a composite key. In Orders(OrderID, ItemID, ItemName, Qty), ItemName depends only on ItemID. 2NF: Items(ItemID, ItemName), OrderItems(OrderID, ItemID, Qty).',
    feedback: 'Excellent — clear definition, apt example and a correct 2NF split.',
    strengths: ['Apt partial-dependency example', 'Correct 2NF relations and keys'],
    improve: ['Mark primary keys explicitly'],
    file: 'a4_q2_2nf.pdf',
    fsize: '1.0',
  },
  {
    topic: '3NF & BCNF',
    marks: 10,
    score: 7,
    q: 'Differentiate <b>3NF</b> and <b>BCNF</b>. For the schema shown, determine the highest normal form it satisfies and decompose to BCNF if needed, proving the decomposition is <b>lossless</b>.',
    answer:
      '3NF allows a non-prime attribute to depend on a key; BCNF requires every determinant to be a candidate key. The schema is in 3NF but not BCNF. Decompose on the violating FD into two relations.',
    feedback:
      'Good distinction and the right decomposition, but the lossless-join proof is missing.',
    strengths: ['Correct BCNF definition', 'Right decomposition target'],
    improve: ['Prove the join is lossless', 'Add a BCNF-violating counter-example'],
    file: 'a4_q3_bcnf.pdf',
    fsize: '1.3',
  },
  {
    topic: 'Application',
    marks: 10,
    score: 6,
    q: 'For a real-world e-commerce scenario, design a schema, identify anomalies in an un-normalized version, and show your normalized design up to <b>3NF</b>. Attach an ER sketch (a photo of a hand-drawn diagram is fine).',
    answer:
      'Chose an e-commerce Orders scenario. Un-normalized table mixes customer, product and order data, causing update and insertion anomalies. Normalized to 3NF: Customers, Products, Orders, OrderLines. ER sketch attached.',
    feedback:
      'Solid design and a clear ER sketch; the anomaly analysis needs more depth to score higher.',
    strengths: ['Realistic schema normalized to 3NF', 'Hand-drawn ER sketch attached'],
    improve: ['Explain each anomaly with a row example', 'Label cardinalities on the ER diagram'],
    file: 'a4_q4_er_diagram.jpg',
    fsize: '2.0',
  },
];

const totalMarks = QUESTIONS.reduce((sum, q) => sum + q.marks, 0); // 40
const scored = QUESTIONS.reduce((sum, q) => sum + q.score, 0); // 30
const pct = Math.round((scored / totalMarks) * 100); // 75
const grade = pct >= 80 ? 'A' : pct >= 70 ? 'A−' : pct >= 60 ? 'B+' : 'B'; // A−

export const ASSIGNMENT: Assignment = {
  title: 'Normalization Problem Set · A4',
  course: 'Database Systems',
  code: 'CS502-A4',
  from: 'Dr. Iyer',
  qCount: QUESTIONS.length,
  totalMarks,
  scored,
  opensDay: 'Mon',
  opensTime: '9:00 AM',
  dueDay: 'Fri',
  dueTime: '11:59 PM',
  dueDate: '6 Jun 2026',
  upload: { maxFiles: 5, maxSizeMB: 15, formats: ['PDF', 'DOCX', 'PNG', 'JPG'] },
  instructions: [
    'This is a take-home assignment. The submission window is open for several days.',
    'Answer each question by typing directly and/or attaching files. Handwritten scans are fine — snap a photo straight from this phone.',
    'Use <b>Save & close</b> to keep working over several sittings — your answers stay editable until the deadline.',
    "Use <b>Submit</b> only when you are finished. Submitting is final and locks your answers — you can't edit after that.",
  ],
  questions: QUESTIONS,
  graded: {
    by: 'Dr. Iyer',
    on: '7 Jun 2026',
    grade,
    overall:
      'A strong submission overall. Your dependency theory and 2NF decomposition are accurate and clearly worked. To reach the top band, prove your BCNF decomposition is lossless step by step and deepen the anomaly analysis in the applied question.',
    integrity: {
      warnings: 1,
      events: [
        { sev: 'warn', msg: 'Text similarity of 14% with another submission', at: 'Q3' },
        { sev: 'info', msg: 'Edited and re-saved close to the deadline', at: 'Fri 11:40 PM' },
      ],
    },
  },
};
