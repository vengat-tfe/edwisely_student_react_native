jest.mock('react-native', () => ({
  AppState: {
    addEventListener: jest.fn(() => ({ remove: jest.fn() })),
  },
  BackHandler: {
    addEventListener: jest.fn(() => ({ remove: jest.fn() })),
  },
  Clipboard: {
    getString: jest.fn().mockResolvedValue(''),
  },
  NativeModules: {
    ExamGuardNative: null,
  },
  NativeEventEmitter: jest.fn().mockImplementation(() => ({
    addListener: jest.fn(() => ({ remove: jest.fn() })),
  })),
  Platform: { OS: 'android' },
}));

// Provide XMLHttpRequest stub for Node environment
global.XMLHttpRequest = class MockXHR {
  open = jest.fn();
  send = jest.fn();
  setRequestHeader = jest.fn();
  status = 200;
  responseText = '';
};