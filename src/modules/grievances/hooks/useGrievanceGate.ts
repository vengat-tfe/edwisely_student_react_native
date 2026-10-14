// Every grievance screen is gated on the backend's per-college `enabled` flag (same as the
// web app, which redirects to Help when it's off). Returns `ready` once the config is known
// and the feature is on; pops back to Help when it's off.
import { useEffect } from 'react';
import { useNavigation } from '@react-navigation/native';

import type { GrievanceConfig } from '../types';
import { useGrievanceConfig } from './useGrievances';

export const useGrievanceGate = (): { ready: boolean; config: GrievanceConfig | undefined } => {
  const navigation = useNavigation();
  const config = useGrievanceConfig();

  useEffect(() => {
    if (config && !config.enabled) navigation.getParent()?.goBack();
  }, [config, navigation]);

  return { ready: config?.enabled === true, config };
};
