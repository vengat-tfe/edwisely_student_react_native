// PUBLIC BARREL for the Activity Wall module. Other layers import ONLY from here.
import { defineModule } from '@core/module';

import { ActivitywallNavigator } from './routes';

const activitywallModule = defineModule({
  id: 'activitywall',
  navEntry: { name: 'activitywall', navigator: ActivitywallNavigator, protected: true },
});

export default activitywallModule;

export type { ActivitywallStackParamList } from './types';

// Public API — the course module's Tasks tab is the same wall scoped to one subject
// (college_subject_mapping_id), reusing the fetch + the mapped view-model + routing.
export { fetchActivityWall, markSeenResults } from './services/activityWallApi';
export type { WallPageResult, WallParams } from './services/activityWallApi';
export type { FacultyItem, ButtonPhase, ActivityStatus } from './types';

// Shared "add to plan" bits — reused by the dashboard "From your faculty" feed so its + button
// behaves exactly like the wall's (deadline chooser → planner task).
export { DeadlineChooser, planDeadline } from './components';

// Push-notification tap → activity screen (used by @app's usePushNotificationRedirect).
export { resolvePushTarget, pushDataOf, ACTIVITY_WALL_ROUTE } from './pushTarget';
export type { PushTarget } from './pushTarget';
