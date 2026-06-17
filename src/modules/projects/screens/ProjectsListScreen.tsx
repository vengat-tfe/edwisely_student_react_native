// List screen — the Projects landing. Owns the list query; pushes Detail.
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { useProjectsList } from '../hooks/useProjects';
import type { ProjectsStackParamList } from '../types';
import { ListView } from './ListView';
import { Centered, useProjectsStatusBar } from './shared';

type Nav = NativeStackNavigationProp<ProjectsStackParamList, 'ProjectsList'>;

export const ProjectsListScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  useProjectsStatusBar(false); // light icons over the plum hero
  const listQuery = useProjectsList();

  if (listQuery.isLoading) return <Centered loading />;
  if (listQuery.isError)
    return <Centered error={listQuery.error} onRetry={() => void listQuery.refetch()} />;

  return (
    <ListView
      projects={listQuery.data ?? []}
      onOpen={(id) => navigation.navigate('ProjectsDetail', { projectId: id })}
      // Root of the nested stack → goBack bubbles to the parent and pops to Dashboard.
      onBack={() => navigation.goBack()}
    />
  );
};
