// PUBLIC BARREL for the course module. Other layers import ONLY from here.
import { defineModule } from '@core/module';

import { CourseNavigator } from './routes';

const courseModule = defineModule({
  id: 'course',
  navEntry: { name: 'course', navigator: CourseNavigator, protected: true },
});

export default courseModule;

export type { CourseStackParamList } from './types';
