// Feedback screen — marks, evaluator comments, rubric, submission files for one
// graded step. Owns the file-preview modal. Reuses the cached detail query.
import { useEffect, useState } from 'react';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { showToast } from '@core/utils';

import { useProjectDetail } from '../hooks/useProjects';
import type { ProjFile, ProjectsStackParamList, Step } from '../types';
import { FeedbackView } from './FeedbackView';
import { FilePreview } from './sheets';
import { Centered, useProjectsStatusBar } from './shared';

type Nav = NativeStackNavigationProp<ProjectsStackParamList, 'ProjectsFeedback'>;

export const ProjectsFeedbackScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const { projectId, stepId } =
    useRoute<RouteProp<ProjectsStackParamList, 'ProjectsFeedback'>>().params;
  useProjectsStatusBar(true); // dark icons over the light surface

  const [previewFile, setPreviewFile] = useState<ProjFile | null>(null);

  const detailQuery = useProjectDetail(projectId); // cached from Detail → immediate
  const p = detailQuery.data ?? null;
  const step = p?.steps.find((x: Step) => x.id === stepId) ?? null;
  const stepNo = p ? p.steps.findIndex((x: Step) => x.id === stepId) + 1 : 0;

  useEffect(() => {
    if (p && !step) navigation.goBack();
  }, [p, step, navigation]);

  if (!p || !step) return <Centered loading />;

  return (
    <>
      <FeedbackView
        p={p}
        step={step}
        stepNo={stepNo}
        stepTotal={p.steps.length}
        onBack={() => navigation.goBack()}
        onViewFile={(f) => setPreviewFile(f)}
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
