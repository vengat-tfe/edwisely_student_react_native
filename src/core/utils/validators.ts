/**
 * Composable field validators. Each returns an i18n key (or undefined when valid)
 * so callers translate the message via @core/i18n. Used by module forms.
 */
export type ValidationKey =
  | 'validation.required'
  | 'validation.email'
  | 'validation.minLength'
  | 'validation.maxLength'
  | 'validation.passwordWeak';

export type Validator = (value: string) => ValidationKey | undefined;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const required: Validator = (value) =>
  value.trim().length === 0 ? 'validation.required' : undefined;

export const email: Validator = (value) =>
  EMAIL_RE.test(value.trim()) ? undefined : 'validation.email';

export const minLength =
  (n: number): Validator =>
  (value) =>
    value.length < n ? 'validation.minLength' : undefined;

export const maxLength =
  (n: number): Validator =>
  (value) =>
    value.length > n ? 'validation.maxLength' : undefined;

/** Returns the first failing validator's key, or undefined when all pass. */
export const runValidators = (
  value: string,
  validators: Validator[],
): ValidationKey | undefined => {
  for (const validate of validators) {
    const result = validate(value);
    if (result) return result;
  }
  return undefined;
};
