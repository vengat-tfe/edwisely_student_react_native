// PUBLIC BARREL for the attendance module. Other layers import ONLY from here.
import { defineModule } from '@core/module';

import { AttendanceNavigator } from './routes';

const attendanceModule = defineModule({
  id: 'attendance',
  navEntry: { name: 'attendance', navigator: AttendanceNavigator, protected: true },
});

export default attendanceModule;

export type { AttendanceStackParamList } from './types';
