import { violationBus } from '../utils/ViolationEventBus';
import { NetworkMonitorGuard } from '../guards/NetworkMonitorGuard';

beforeEach(() => {
  violationBus.clearLog();
  // Provide a basic fetch in Node environment
  global.fetch = jest.fn().mockResolvedValue(
    new Response('ok', { status: 200 })
  );
});

afterEach(() => {
  const guard = new NetworkMonitorGuard({});
  guard.stop();
});

test('blocks fetch calls to OpenAI', async () => {
  const guard = new NetworkMonitorGuard({});
  guard.start();

  const response = await fetch('https://api.openai.com/v1/chat/completions');

  expect(response.status).toBe(403);
  expect(violationBus.getLog()[0].type).toBe('AI_API_CALL_DETECTED');
  guard.stop();
});

test('allows normal fetch calls through', async () => {
  const guard = new NetworkMonitorGuard({});
  guard.start();

  const response = await fetch('https://yourapi.example.com/questions');

  expect(response.status).toBe(200);
  expect(violationBus.getLog()).toHaveLength(0);
  guard.stop();
});

test('blocks custom blocked domains from config', async () => {
  const guard = new NetworkMonitorGuard({ blockedDomains: ['my-ai-service.com'] });
  guard.start();

  const response = await fetch('https://my-ai-service.com/generate');

  expect(response.status).toBe(403);
  expect(violationBus.getLog()[0].type).toBe('AI_API_CALL_DETECTED');
  guard.stop();
});

test('logs the correct domain in violation metadata', async () => {
  const guard = new NetworkMonitorGuard({});
  guard.start();

  await fetch('https://api.anthropic.com/v1/messages');

  const log = violationBus.getLog();
  expect(log[0].metadata?.url).toBe('https://api.anthropic.com/v1/messages');
  guard.stop();
});