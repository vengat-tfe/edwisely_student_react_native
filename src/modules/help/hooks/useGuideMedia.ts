// The walkthrough-video index for the signed-in faculty's college — fetched once per
// college per session and shared by every Help Center row and the guide screen.
// Never errors: while it loads (or if it fails) the index is simply empty, so the Help
// Center renders exactly as it does without videos.
import { useQuery } from '@tanstack/react-query';

import { selectAuthProfile } from '@modules/auth';
import { useAppSelector } from '@store/hooks';

import {
  fetchGuideMedia,
  mediaFor,
  type GuideMedia,
  type GuideMediaIndex,
} from '../services/guideMedia';

const EMPTY: GuideMediaIndex = {};

export const useGuideMedia = (): GuideMediaIndex => {
  // The student's own college. Not `meta.collegeId`, which is only the brand's first
  // configured college and would pick the wrong folder on multi-college brands.
  const collegeId = useAppSelector(selectAuthProfile)?.college_id ?? 0;
  const q = useQuery({
    queryKey: ['helpCenter', 'guideMedia', collegeId],
    queryFn: () => fetchGuideMedia(collegeId),
    enabled: collegeId > 0,
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
    meta: { silent: true },
  });
  return q.data ?? EMPTY;
};

/** One card's video, or undefined. */
export const useCardMedia = (title: string, guideKey?: string): GuideMedia | undefined =>
  mediaFor(useGuideMedia(), title, guideKey);
