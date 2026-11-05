// The module owns its routes. Mounted by the RootNavigator as a nested stack.
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { LiveClassChannels } from './components/LiveClassChannels';
import { LiveClassDetailScreen } from './screens/LiveClassDetailScreen';
import { LiveClassListScreen } from './screens/LiveClassListScreen';
import { LiveClassMaterialScreen } from './screens/LiveClassMaterialScreen';
import type { LiveClassStackParamList } from './types';

const Stack = createNativeStackNavigator<LiveClassStackParamList>();

// No native header — every screen draws its own gradient Header (components/atoms.tsx).
// Realtime channels are mounted HERE (not per screen) so they survive pushing Detail over List.
export const LiveClassNavigator = (): JSX.Element => (
  <>
    <LiveClassChannels />
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="LiveClassList" component={LiveClassListScreen} />
      <Stack.Screen name="LiveClassDetail" component={LiveClassDetailScreen} />
      <Stack.Screen name="LiveClassMaterial" component={LiveClassMaterialScreen} />
    </Stack.Navigator>
  </>
);
