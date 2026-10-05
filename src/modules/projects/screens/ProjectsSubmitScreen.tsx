// Submit screen — checkpoint submission for one step. Owns the submit mutation;
// pops back to Detail on success. Reuses the cached detail query (no extra spinner).
import { useEffect, useRef, useState } from 'react';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { hideLoader, showAlert, showLoader, showToast } from '@core/utils';

import { prDerive, prStepClosed } from '../data/projects';
import { useProjectActions, useProjectDetail } from '../hooks/useProjects';
import type { ProjFile, ProjectsStackParamList, Step } from '../types';
import { FilePreview } from './sheets';
import { Centered, useProjectsStatusBar } from './shared';
import { SubmitView } from './SubmitView';

type Nav = NativeStackNavigationProp<ProjectsStackParamList, 'ProjectsSubmit'>;

/** While this screen is open, re-check the project this often so a faculty grade that lands
 *  meanwhile is noticed (individual projects don't poll otherwise). */
const SUBMIT_POLL_MS = 15_000;

export const ProjectsSubmitScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const { projectId, stepId } =
    useRoute<RouteProp<ProjectsStackParamList, 'ProjectsSubmit'>>().params;
  useProjectsStatusBar(true); // dark icons over the light surface

  const [previewFile, setPreviewFile] = useState<ProjFile | null>(null);

  const detailQuery = useProjectDetail(projectId, { pollMs: SUBMIT_POLL_MS }); // cached → immediate
  const actions = useProjectActions(projectId);
  const p = detailQuery.data ?? null;
  const step = p?.steps.find((x: Step) => x.id === stepId) ?? null;
  const stepNo = p ? p.steps.findIndex((x: Step) => x.id === stepId) + 1 : 0;

  // Step vanished (shouldn't happen via normal nav) — bail back to Detail.
  useEffect(() => {
    if (p && !step) navigation.goBack();
  }, [p, step, navigation]);

  // Graded (by the poll above, the pre-submit re-check, or already on open) → go straight to
  // the Feedback screen. `replace`, so Back returns to the project, not a dead Submit screen.
  // Never mid-upload — the submit settles first.
  const isGraded = step?.sub?.state === 'graded';
  const submitPending = actions.submit.isPending;
  const redirected = useRef(false);
  useEffect(() => {
    if (!isGraded || submitPending || redirected.current) return;
    redirected.current = true;
    navigation.replace('ProjectsFeedback', { projectId, stepId });
    showToast('Your faculty has graded this checkpoint');
  }, [isGraded, submitPending, navigation, projectId, stepId]);

  // Block the screen behind the shared global loader while the submission uploads
  // (a labeled overlay so a slow attachment upload reads as progress, not a freeze).
  // Uses showLoader/hideLoader rather than the New-Arch-flaky <LoadingOverlay/> Modal.
  const submitting = actions.submit.isPending;
  const loaderShown = useRef(false);
  useEffect(() => {
    if (submitting && !loaderShown.current) {
      loaderShown.current = true;
      showLoader('Submitting…');
    } else if (!submitting && loaderShown.current) {
      loaderShown.current = false;
      hideLoader();
    }
  }, [submitting]);
  useEffect(
    () => () => {
      if (loaderShown.current) {
        loaderShown.current = false;
        hideLoader();
      }
    },
    [],
  );
  // Upload progress on the loader ("Uploading… 42%" → "Finishing…"). The shared loader has no
  // "update label" call, so re-label the ALREADY-visible overlay: showLoader re-broadcasts with
  // the new label and the immediate hideLoader restores the reference count (the overlay stays
  // up because this screen's own showLoader above is still outstanding).
  const lastPct = useRef(-1);
  const relabel = (label: string): void => {
    if (!loaderShown.current) return;
    showLoader(label);
    hideLoader();
  };
  const onUploadProgress = (sent: number, total: number): void => {
    const pct = total > 0 ? Math.min(100, Math.floor((sent / total) * 100)) : 0;
    if (pct === lastPct.current) return; // only re-render the overlay when the % changes
    lastPct.current = pct;
    relabel(`Uploading… ${pct}%`);
  };

  if (!p || !step) return <Centered loading />;

  // A submitted checkpoint whose own window has closed (or whose project has closed) is
  // view-only — the student can read their submission but can't edit or re-submit it.
  // A GRADED checkpoint is final too — even while its window is still open — so faculty's
  // grade can't be overwritten by a resubmission from a screen opened before grading.
  const graded = step.sub?.state === 'graded';
  const readOnly =
    graded || (!!step.sub && (prStepClosed(p, p.steps, stepNo - 1) || prDerive(p) === 'closed'));

  /** Re-fetch right before submitting: this screen keeps the state it opened with (only group
   *  projects poll), so faculty may have graded the checkpoint — or it may have closed — while
   *  the student was here. Returns true when it's still OK to submit. If the refetch itself
   *  fails (e.g. offline), let the submit proceed — the server has the final say. */
  const stillSubmittable = async (): Promise<boolean> => {
    const fresh = await detailQuery.refetch().catch(() => null);
    const fp = fresh?.data;
    if (!fp) return true;
    const idx = fp.steps.findIndex((x) => x.id === stepId);
    const fs = fp.steps[idx];
    // Graded meanwhile → don't submit; the refetched data flips isGraded and the effect
    // above moves the student to the Feedback screen.
    if (fs?.sub?.state === 'graded') return false;
    if (prDerive(fp) === 'closed' || (idx >= 0 && prStepClosed(fp, fp.steps, idx))) {
      showAlert(
        'The submission window for this checkpoint has closed.',
        undefined,
        'Submission closed',
      );
      return false;
    }
    return true;
  };

  return (
    <>
      <SubmitView
        p={p}
        step={step}
        stepNo={stepNo}
        stepTotal={p.steps.length}
        readOnly={readOnly}
        readOnlyReason={graded ? 'graded' : 'closed'}
        onViewFeedback={
          graded ? () => navigation.replace('ProjectsFeedback', { projectId, stepId }) : undefined
        }
        onViewFile={(f) => setPreviewFile(f)}
        onBack={() => navigation.goBack()}
        onSubmit={({ files, text, late }) => {
          const title = `${p.title} – ${step.title}`.slice(0, 180);
          lastPct.current = -1;
          // Hold a loader from the tap through the freshness check AND the whole upload (the
          // mutation's own loader nests inside it), so there's no flicker between the two.
          showLoader('Submitting…');
          void stillSubmittable()
            .then((ok) =>
              ok
                ? actions.submit
                    .mutateAsync({
                      checkpointId: step.id,
                      title,
                      abstract: text,
                      files,
                      onProgress: onUploadProgress,
                      onFinishing: () => relabel('Finishing…'),
                    })
                    .then(() => {
                      navigation.goBack();
                      showToast(late ? 'Submitted (late)' : 'Step submitted');
                    })
                : undefined,
            )
            .catch(() => undefined)
            .finally(hideLoader);
        }}
      />
      <FilePreview
        visible={previewFile != null}
        file={previewFile}
        onClose={() => setPreviewFile(null)}
        onToast={showToast}
      />
    </>
  );
};
