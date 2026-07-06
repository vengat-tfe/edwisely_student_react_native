import { violationBus } from '../utils/ViolationEventBus';

beforeEach(() => violationBus.clearLog());

test('emits a violation and stores it in the log', () => {
  const listener = jest.fn();
  const unsub = violationBus.subscribe(listener);

  violationBus.emit('AI_APP_DETECTED', 'ChatGPT detected');

  expect(listener).toHaveBeenCalledTimes(1);
  expect(listener.mock.calls[0][0].type).toBe('AI_APP_DETECTED');
  expect(listener.mock.calls[0][0].severity).toBe('critical');
  unsub();
});

test('counts critical violations correctly', () => {
  violationBus.emit('AI_APP_DETECTED', 'test');
  violationBus.emit('SCREENSHOT_TAKEN', 'test');
  violationBus.emit('BACK_BUTTON_PRESSED', 'test');

  expect(violationBus.criticalCount).toBe(1);
  expect(violationBus.highCount).toBe(1);
});

test('clearLog resets everything', () => {
  violationBus.emit('AI_APP_DETECTED', 'test');
  violationBus.clearLog();
  expect(violationBus.getLog()).toHaveLength(0);
});