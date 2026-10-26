// Self-learning progress — MOCK service. There is no self-learning API yet, so the
// student's progress (SLState) is persisted locally per course in MMKV. The shape mirrors
// what a backend would own: one read (getProgress) and one write (saveProgress) of the
// whole state, with every rule applied client-side by selflearn/engine.
//
// Swapping in the real API: replace these two functions (and, once the backend applies the
// rules itself, route each engine transition in useSelfLearn to its endpoint). Nothing else
// reads MMKV.
import { storage } from '@core/storage';

import { initialState, reconcile } from '../selflearn/engine';
import type { SLCourse, SLPolicy, SLState } from '../selflearn/types';

const KEY = (csmId: number): string => `course.selfLearn.v1.${csmId}`;

interface Saved {
  /** unit_ids the state was saved against — lets reconcile() survive syllabus edits. */
  unitIds: number[];
  state: SLState;
}

// MOCK — the college's rule comes from the backend once it exists.
const COLLEGE_POLICY: SLPolicy = 'advance';

export const selfLearnApi = {
  getProgress: (course: SLCourse): Promise<SLState> => {
    const saved = storage.getObject<Saved>(KEY(course.csmId));
    if (!saved?.state?.units) {
      // Persist the fresh state right away so the course list (peekProgress) counts this
      // course's real units — topic-less units are left off the path, so the raw
      // unitsCount it falls back to can be higher.
      const fresh = initialState(course, COLLEGE_POLICY);
      storage.setObject<Saved>(KEY(course.csmId), {
        unitIds: course.units.map((u) => u.unitId),
        state: fresh,
      });
      return Promise.resolve(fresh);
    }
    return Promise.resolve(reconcile(course, saved.state, saved.unitIds));
  },

  /** Last saved progress without the course content (course-list rows). The real API would
   *  return this per course alongside getCourses. */
  peekProgress: (csmId: number): SLState | undefined => storage.getObject<Saved>(KEY(csmId))?.state,

  saveProgress: (course: SLCourse, state: SLState): Promise<SLState> => {
    storage.setObject<Saved>(KEY(course.csmId), {
      unitIds: course.units.map((u) => u.unitId),
      state,
    });
    return Promise.resolve(state);
  },
};
