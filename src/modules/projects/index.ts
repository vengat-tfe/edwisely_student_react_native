// PUBLIC BARREL for the projects module. Other layers import ONLY from here.
import { defineModule } from '@core/module';

import { ProjectsNavigator } from './routes';

const projectsModule = defineModule({
  id: 'projects',
  navEntry: { name: 'projects', navigator: ProjectsNavigator, protected: true },
});

export default projectsModule;

export { useProjectsNeedCount } from './hooks/useProjects';
export type { ProjectsStackParamList } from './types';
