// Submit screen — checkpoint submission for one step. Owns the submit mutation;
// pops back to Detail on success. Reuses the cached detail query (no extra spinner).
import { useEffect } from 'react';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { LoadingOverlay } from '@core/components';
import { showToast } from '@core/utils';

import { useProjectActions, useProjectDetail } from '../hooks/useProjects';
import { PT } from '../theme';
import type { ProjectsStackParamList, Step } from '../types';
import { Centered, useProjectsStatusBar } from './shared';
import { SubmitView } from './SubmitView';

type Nav = NativeStackNavigationProp<ProjectsStackParamList, 'ProjectsSubmit'>;

export const ProjectsSubmitScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const { projectId, stepId } =
    useRoute<RouteProp<ProjectsStackParamList, 'ProjectsSubmit'>>().params;
  useProjectsStatusBar(true); // dark icons over the light surface

  const detailQuery = useProjectDetail(projectId); // cached from Detail → immediate
  const actions = useProjectActions(projectId);
  const p = detailQuery.data ?? null;
  const step = p?.steps.find((x: Step) => x.id === stepId) ?? null;
  const stepNo = p ? p.steps.findIndex((x: Step) => x.id === stepId) + 1 : 0;

  // Step vanished (shouldn't happen via normal nav) — bail back to Detail.
  useEffect(() => {
    if (p && !step) navigation.goBack();
  }, [p, step, navigation]);

  if (!p || !step) return <Centered loading />;

  return (
    <>
      <SubmitView
        p={p}
        step={step}
        stepNo={stepNo}
        stepTotal={p.steps.length}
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
      {/* Block the screen while the submission is uploading. */}
      <LoadingOverlay visible={actions.submit.isPending} color={PT.solid} />
    </>
  );
};
