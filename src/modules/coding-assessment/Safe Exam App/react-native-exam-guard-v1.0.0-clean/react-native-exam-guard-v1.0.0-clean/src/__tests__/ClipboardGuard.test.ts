import { violationBus } from '../utils/ViolationEventBus';
import { ClipboardGuard } from '../guards/ClipboardGuard';

beforeEach(() => violationBus.clearLog());

test('flags AI-generated clipboard content', () => {
  const guard = new ClipboardGuard();
  // @ts-expect-error — testing private method
  guard.inspectContent('As an AI language model, here is a detailed explanation...', 'test');

  const log = violationBus.getLog();
  expect(log).toHaveLength(1);
  expect(log[0].type).toBe('AI_CLIPBOARD_CONTENT');
  expect(log[0].severity).toBe('high');
});

test('flags unusually long pastes', () => {
  const guard = new ClipboardGuard();
  // @ts-expect-error — testing private method
  guard.inspectContent('x'.repeat(600), 'test');

  const log = violationBus.getLog();
  expect(log).toHaveLength(1);
  expect(log[0].severity).toBe('medium');
});

test('ignores short pastes', () => {
  const guard = new ClipboardGuard();
  // @ts-expect-error — testing private method
  guard.inspectContent('short text', 'test');

  expect(violationBus.getLog()).toHaveLength(0);
});