// List screen — the Projects landing. Owns the list query; pushes Detail.
import { useCallback, useState } from 'react';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { useProjectsList } from '../hooks/useProjects';
import type { ProjectsStackParamList } from '../types';
import { ListView, ProjectsListSkeleton } from './ListView';
import { Centered, useProjectsStatusBar } from './shared';

type Nav = NativeStackNavigationProp<ProjectsStackParamList, 'ProjectsList'>;

export const ProjectsListScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  useProjectsStatusBar(false); // light icons over the plum hero
  const listQuery = useProjectsList();
  const { refetch } = listQuery;
  const [refreshing, setRefreshing] = useState(false);

  // Always hit get_my_projects when the screen is focused — the initial launch AND
  // every return from Detail (the screen stays mounted across that navigation, so
  // refetchOnMount alone wouldn't cover it). Guarantees the dashboard is live, not cache.
  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );

  // Pull-to-refresh: re-call get_my_projects; keep the list visible with the pull
  // spinner (not the full-screen loader) while it refreshes.
  const onRefresh = useCallback(() => {
    setRefreshing(true);
    void refetch().finally(() => setRefreshing(false));
  }, [refetch]);

  // No cached data on launch: while the initial/focus fetch is in flight, show the
  // content-shaped shimmer instead of stale rows. Pull-to-refresh is excluded so the
  // list stays put with its own spinner.
  if ((listQuery.isPending || listQuery.isFetching) && !refreshing) return <ProjectsListSkeleton />;
  if (listQuery.isError && !listQuery.data)
    return <Centered error={listQuery.error} onRetry={() => void refetch()} />;

  return (
    <ListView
      projects={listQuery.data ?? []}
      refreshing={refreshing}
      onRefresh={onRefresh}
      onOpen={(id) => navigation.navigate('ProjectsDetail', { projectId: id })}
      // Root of the nested stack → goBack bubbles to the parent and pops to Dashboard.
      onBack={() => navigation.goBack()}
    />
  );
};
