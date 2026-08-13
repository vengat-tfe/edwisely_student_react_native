import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { GuideScreen } from './screens/GuideScreen';
import { HelpHomeScreen } from './screens/HelpHomeScreen';
import { TicketDetailScreen } from './screens/TicketDetailScreen';
import { TicketListScreen } from './screens/TicketListScreen';
import type { HelpStackParamList } from './types';

const Stack = createNativeStackNavigator<HelpStackParamList>();

export const HelpNavigator = (): JSX.Element => (
  // No native header — every screen draws its own PageHeader.
  <Stack.Navigator screenOptions={{ headerShown: false, gestureEnabled: false }}>
    <Stack.Screen name="HelpHome" component={HelpHomeScreen} />
    <Stack.Screen name="TicketList" component={TicketListScreen} />
    <Stack.Screen name="TicketDetail" component={TicketDetailScreen} />
    <Stack.Screen name="HelpGuide" component={GuideScreen} />
  </Stack.Navigator>
);
