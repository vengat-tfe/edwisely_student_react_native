// PUBLIC BARREL for the timetable module. Other layers import ONLY from here.
import { defineModule } from '@core/module';

import { TimetableNavigator } from './routes';

const timetableModule = defineModule({
  id: 'timetable',
  navEntry: { name: 'timetable', navigator: TimetableNavigator, protected: true },
});

export default timetableModule;

export type { TimetableStackParamList } from './types';
