// The module owns its routes. Mounted by the RootNavigator as a nested stack.
//
// No native header — every screen draws its own hero or PageHeader, as the prototype does.
// `usePlaygroundPersist` is mounted here, once, so every screen's edits are saved to MMKV
// without each screen having to remember to.
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { usePlaygroundPersist } from './hooks/usePlaygroundPersist';
import { EditorScreen } from './screens/EditorScreen';
import { MlListScreen } from './screens/MlListScreen';
import { MlProblemScreen } from './screens/MlProblemScreen';
import { NotebookScreen } from './screens/NotebookScreen';
import { PlaygroundHomeScreen } from './screens/PlaygroundHomeScreen';
import { RunDetailScreen } from './screens/RunDetailScreen';
import type { PlaygroundStackParamList } from './types';

const Stack = createNativeStackNavigator<PlaygroundStackParamList>();

export const PlaygroundNavigator = (): JSX.Element => {
  usePlaygroundPersist();
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="PlaygroundHome" component={PlaygroundHomeScreen} />
      <Stack.Screen name="Editor" component={EditorScreen} />
      <Stack.Screen name="RunDetail" component={RunDetailScreen} />
      <Stack.Screen name="Notebook" component={NotebookScreen} />
      <Stack.Screen name="MlList" component={MlListScreen} />
      <Stack.Screen name="MlProblem" component={MlProblemScreen} />
    </Stack.Navigator>
  );
};
