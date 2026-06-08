import { email, minLength, required, runValidators } from '../validators';

describe('validators', () => {
  it('required flags empty/whitespace input', () => {
    expect(required('')).toBe('validation.required');
    expect(required('   ')).toBe('validation.required');
    expect(required('x')).toBeUndefined();
  });

  it('email validates address shape', () => {
    expect(email('not-an-email')).toBe('validation.email');
    expect(email('user@example.com')).toBeUndefined();
  });

  it('minLength enforces length', () => {
    expect(minLength(6)('123')).toBe('validation.minLength');
    expect(minLength(6)('123456')).toBeUndefined();
  });

  it('runValidators returns the first failing key', () => {
    expect(runValidators('', [required, email])).toBe('validation.required');
    expect(runValidators('bad', [required, email])).toBe('validation.email');
    expect(runValidators('user@example.com', [required, email])).toBeUndefined();
  });
});
