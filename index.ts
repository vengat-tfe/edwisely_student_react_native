import 'react-native-gesture-handler';
import { registerRootComponent } from 'expo';

import { registerBackgroundPushHandler } from '@core/push';

import App from './App';

// FCM background / killed-state receive handler — must be registered at the entry, outside React.
// Currently only logs the received message (dev builds).
registerBackgroundPushHandler();

// registerRootComponent calls AppRegistry.registerComponent('main', () => App).
registerRootComponent(App);
