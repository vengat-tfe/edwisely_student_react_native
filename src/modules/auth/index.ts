// PUBLIC BARREL for the auth module. Other layers import ONLY from here.
import { defineModule } from '@core/module';

import { AuthNavigator } from './routes';
import { authReducer } from './store/slice';

const authModule = defineModule({
  id: 'auth',
  navEntry: { name: 'auth', navigator: AuthNavigator, protected: false }, // public: the login gate
  slice: { name: 'auth', reducer: authReducer },
});

export default authModule;

// Public surface used by @app (navigation/guards) and other modules:
export {
  authLoggedIn,
  authLoggedOut,
  selectIsAuthenticated,
  selectAuthProfile,
  selectAuthMeta,
  selectDisplayName,
} from './store/slice';
export { useSessionBootstrap } from './hooks/useSessionBootstrap';
export { useLogout } from './hooks/useLogout';
export type { AuthStackParamList, ProfileData, LoginMeta } from './types';
