// PUBLIC BARREL for the live-interactive-teaching module. Other layers import
// ONLY from here.
import { defineModule } from '@core/module';

import { LiveInteractiveTeachingNavigator } from './routes';

const liveInteractiveTeachingModule = defineModule({
  id: 'live-interactive-teaching',
  navEntry: {
    name: 'live-interactive-teaching',
    navigator: LiveInteractiveTeachingNavigator,
    protected: true,
  },
});

export default liveInteractiveTeachingModule;

export type { LiveInteractiveTeachingStackParamList } from './types';
export { QrScanner } from './QrScanner';
// The live question renderer (HTML / tables / images / code / LaTeX) — reused by Live Survey so
// both live flows render faculty-authored questions and options identically.
export { ImageViewer, InlineImage, isRichContent, RichText } from './RichContent';
