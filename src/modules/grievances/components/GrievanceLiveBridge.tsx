// Renders nothing. Mounted ONCE in the authenticated shell so grievance live updates run
// wherever the student is in the app — only when the college has grievances switched on.
import { useGrievanceLive } from '../hooks/useGrievanceLive';
import { useGrievanceConfig } from '../hooks/useGrievances';

export const GrievanceLiveBridge = (): null => {
  const config = useGrievanceConfig();
  useGrievanceLive(config?.enabled === true);
  return null;
};
