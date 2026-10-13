/**
 * Builds `open` params from an activity-feed card, so every place that shows these cards
 * (activity wall, dashboard "From your faculty") opens the SAME native flow the same way.
 *
 * Feature ids are the backend's (getActivityWall / faculty_feed):
 *   6 "Feedback"         → classroom survey (native `general` type), feedback_id = activity_id
 *   7 "Unit Feedback"    → Unit, by the card's unit_id + subject_name
 *   8 "Subject Feedback" → semester questionnaire, the card's subjects_list = legacy feedbacks[]
 *   9 "General Feedback" → semester questionnaire too — same payload as 8 (semester_feedback_id
 *                          + subjects_list), but with an empty subject/teacher, e.g. amenities
 */
import type { FeedbackOpenParams, FeedbackSubject } from './types';

export const FEEDBACK_FEATURE_IDS = { classroom: 6, unit: 7, subject: 8, general: 9 } as const;

export interface FeedbackCardFields {
  featureId?: number;
  activityId?: number;
  title: string;
  /** subject_name. */
  course: string;
  unitId?: number | null;
  feedbackSubjects?: FeedbackSubject[];
}

/**
 * The params for a feedback card, or null when it isn't a feedback card or lacks the ids
 * its flow needs (the caller then falls back to its normal handling).
 */
export const feedbackParamsForCard = (card: FeedbackCardFields): FeedbackOpenParams | null => {
  switch (card.featureId) {
    case FEEDBACK_FEATURE_IDS.classroom:
      return card.activityId ? { type: 'general', feedbackId: card.activityId } : null;
    case FEEDBACK_FEATURE_IDS.unit:
      return card.unitId ? { type: 'unit', unitId: card.unitId, subjectName: card.course } : null;
    case FEEDBACK_FEATURE_IDS.subject:
    case FEEDBACK_FEATURE_IDS.general: {
      const subjects = card.feedbackSubjects ?? [];
      if (subjects.length === 0) return null;
      const cardTitle = card.title.trim();
      return {
        type: 'semester',
        title: cardTitle,
        feedbacks: subjects.map((s) => ({
          id: s.id,
          // The legacy list row shows `title` — subject + who taught it. General Feedback
          // (9) sends both empty, so the row falls back to the card's own title.
          title: [s.subjectName, s.taughtBy].filter(Boolean).join(' - ') || cardTitle,
          submitted: s.submitted ? 1 : 0,
        })),
      };
    }
    default:
      return null;
  }
};

/** Maps a raw `subjects_list` (either feed) to FeedbackSubject[]. */
export const toFeedbackSubjects = (
  raw:
    | { id: number; subject_name?: string | null; taught_by?: string | null; submitted?: number }[]
    | null
    | undefined,
): FeedbackSubject[] =>
  (raw ?? [])
    .filter((s) => s && s.id)
    .map((s) => ({
      id: s.id,
      subjectName: (s.subject_name ?? '').trim(),
      taughtBy: (s.taught_by ?? '').trim(),
      submitted: s.submitted === 1,
    }));
