// Builds the self-learning course CONTENT from data the course page already has.
//   units / topics → the real getCourseOverview syllabus (a unit's "topics" are its
//                    syllabus_names entries — the same lists the Study tab and the
//                    syllabus drawer show, each one a study deck)
//   materials      → the real getStudyContentV2 unit-level materials, when loaded
//   question bank  → MOCK (sampleBank) until the self-learning API serves the college's own
import type { CoMaterial, CourseOverview } from '../types';
import type { SLCourse, SLMaterialRef, SLQuestion, SLUnit } from './types';

/** Questions generated per topic — enough for every attempt to draw fresh ones. */
const SAMPLE_PER_TOPIC = 4;

// MOCK — swapped for the college's question bank when the self-learning API lands.
export const sampleBank = (unitIndex: number, topics: string[]): SLQuestion[] =>
  topics
    .flatMap((t) =>
      Array.from(
        { length: SAMPLE_PER_TOPIC },
        (_, k): Omit<SLQuestion, 'id'> => ({
          unit: unitIndex,
          topic: t,
          q: `${t}: which statement is accurate? (sample question ${k + 1})`,
          options: [
            'A common misconception',
            'The accurate statement',
            'An unrelated definition',
            'A half-true claim',
          ],
          answer: 1,
          explain: 'Sample question. The college’s own question bank replaces this.',
        }),
      ),
    )
    .map((q, k) => ({ ...q, id: `u${unitIndex + 1}-q${k}` }));

const materialKind = (m: CoMaterial): string => {
  const t = (m.file_type || '').toLowerCase();
  if (m.type === 'ppt_deck' || t.includes('ppt')) return 'Slides';
  if (t.includes('pdf')) return 'PDF';
  if (t.includes('mp4') || t.includes('video') || t.includes('mov')) return 'Video';
  if (t.includes('link') || t.includes('url')) return 'Link';
  return 'Doc';
};

const toMaterialRef = (m: CoMaterial): SLMaterialRef => ({
  id: String(m.id),
  title: m.name,
  kind: materialKind(m),
  ...(m.readtime ? { mins: m.readtime } : {}),
  ...(m.faculty_name ? { by: m.faculty_name } : {}),
  raw: m,
});

export const buildCourse = (
  csmId: number,
  name: string,
  overview: CourseOverview,
  materials?: CoMaterial[],
  /** topic name → card count, per unitId, from any getUnitStudyContent already fetched */
  cardCounts?: Record<number, Record<string, number>>,
): SLCourse => {
  // A unit with no syllabus entries has nothing to study or test — keep it off the path.
  const raw = (overview.syllabus?.syllabus ?? []).filter((u) => u.syllabus_names?.length);
  const units = raw.map((u, i): SLUnit => {
    const topics = u.syllabus_names.map((s) => ({
      name: s.syllabus_name,
      cards: cardCounts?.[u.unit_id]?.[s.syllabus_name] ?? null,
    }));
    return {
      unitId: u.unit_id,
      no: i + 1,
      name: u.unit_name,
      topics,
      materials: (materials ?? [])
        .filter((m) => m.unit_id === u.unit_id && m.type === 'unit_level')
        .map(toMaterialRef),
      bank: sampleBank(
        i,
        topics.map((t) => t.name),
      ),
    };
  });
  return {
    csmId,
    name,
    faculty: overview.faculty_details?.faculty_name?.trim() || 'your faculty',
    units,
  };
};
