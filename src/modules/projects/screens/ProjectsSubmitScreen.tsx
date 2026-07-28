// Submit screen — checkpoint submission for one step. Owns the submit mutation;
// pops back to Detail on success. Reuses the cached detail query (no extra spinner).
import { useEffect, useRef, useState } from 'react';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { hideLoader, showLoader, showToast } from '@core/utils';

import { prDerive, prStepClosed } from '../data/projects';
import { useProjectActions, useProjectDetail } from '../hooks/useProjects';
import type { ProjFile, ProjectsStackParamList, Step } from '../types';
import { FilePreview } from './sheets';
import { Centered, useProjectsStatusBar } from './shared';
import { SubmitView } from './SubmitView';

type Nav = NativeStackNavigationProp<ProjectsStackParamList, 'ProjectsSubmit'>;

export const ProjectsSubmitScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const { projectId, stepId } =
    useRoute<RouteProp<ProjectsStackParamList, 'ProjectsSubmit'>>().params;
  useProjectsStatusBar(true); // dark icons over the light surface

  const [previewFile, setPreviewFile] = useState<ProjFile | null>(null);

  const detailQuery = useProjectDetail(projectId); // cached from Detail → immediate
  const actions = useProjectActions(projectId);
  const p = detailQuery.data ?? null;
  const step = p?.steps.find((x: Step) => x.id === stepId) ?? null;
  const stepNo = p ? p.steps.findIndex((x: Step) => x.id === stepId) + 1 : 0;

  // Step vanished (shouldn't happen via normal nav) — bail back to Detail.
  useEffect(() => {
    if (p && !step) navigation.goBack();
  }, [p, step, navigation]);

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

  if (!p || !step) return <Centered loading />;

  // A submitted checkpoint whose own window has closed (or whose project has closed) is
  // view-only — the student can read their submission but can't edit or re-submit it.
  const readOnly = !!step.sub && (prStepClosed(p, p.steps, stepNo - 1) || prDerive(p) === 'closed');

  return (
    <>
      <SubmitView
        p={p}
        step={step}
        stepNo={stepNo}
        stepTotal={p.steps.length}
        readOnly={readOnly}
        onViewFile={(f) => setPreviewFile(f)}
        onBack={() => navigation.goBack()}
        onSubmit={({ files, text, late }) => {
          const title = `${p.title} – ${step.title}`.slice(0, 180);
          void actions.submit
            .mutateAsync({ checkpointId: step.id, title, abstract: text, files })
            .then(() => {
              navigation.goBack();
              showToast(late ? 'Submitted (late)' : 'Step submitted');
            })
            .catch(() => undefined);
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
