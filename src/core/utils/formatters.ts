// Pure, locale-aware formatters. Locale defaults to the active i18n language
// passed by the caller (avoids a hard dependency cycle with @core/i18n).

export const capitalize = (value: string): string =>
  value.length === 0 ? value : value[0]!.toUpperCase() + value.slice(1);

export const truncate = (value: string, max: number): string =>
  value.length <= max ? value : `${value.slice(0, Math.max(0, max - 1))}…`;

export const formatDate = (
  date: Date | string | number,
  locale = 'en',
  options: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'short', day: 'numeric' },
): string => new Intl.DateTimeFormat(locale, options).format(new Date(date));

export const formatCurrency = (amount: number, currency = 'USD', locale = 'en'): string =>
  new Intl.NumberFormat(locale, { style: 'currency', currency }).format(amount);

export const formatNumber = (value: number, locale = 'en'): string =>
  new Intl.NumberFormat(locale).format(value);
