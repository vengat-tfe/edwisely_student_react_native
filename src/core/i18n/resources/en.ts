// Canonical translation resource. This object's SHAPE defines the typed key set
// (see i18next.d.ts). All brands share these strings — no per-brand overrides.
export const en = {
  common: {
    appName: 'Edwisely Student',
    ok: 'OK',
    cancel: 'Cancel',
    save: 'Save',
    delete: 'Delete',
    edit: 'Edit',
    retry: 'Retry',
    loading: 'Loading…',
    submit: 'Submit',
    back: 'Back',
  },
  validation: {
    required: 'This field is required.',
    email: 'Enter a valid email address.',
    minLength: 'Too short.',
    maxLength: 'Too long.',
    passwordWeak: 'Password is too weak.',
  },
  errors: {
    network: 'No connection. Check your network and try again.',
    timeout: 'The request timed out. Try again.',
    unauthorized: 'Your session has expired. Please sign in again.',
    forbidden: 'You do not have access to this.',
    notFound: 'Not found.',
    validation: 'Please check the entered details.',
    server: 'Something went wrong on our end. Try again later.',
    unknown: 'An unexpected error occurred.',
    boundaryTitle: 'Something went wrong',
    boundaryBody: 'The app hit an unexpected error. Please try again.',
  },
  network: {
    offline: 'You are offline.',
  },
  states: {
    emptyTitle: 'Nothing here yet',
    emptyBody: 'There is no data to show.',
  },
  auth: {
    title: 'Sign in',
    email: 'Email',
    password: 'Password',
    signIn: 'Login',
    signOut: 'Sign out',
    signingIn: 'Logging in…',
    failed: 'Sign in failed. Check your credentials.',
  },
  sample: {
    listTitle: 'Items',
    detailTitle: 'Item detail',
    createTitle: 'New item',
    editTitle: 'Edit item',
    nameLabel: 'Name',
    descriptionLabel: 'Description',
    created: 'Item saved.',
  },
  dashboard: {
    title: 'Home',
    workspace: 'Student workspace',
    morning: 'Good morning,',
    afternoon: 'Good afternoon,',
    evening: 'Good evening,',
    tools: 'TOOLS',
    logout: 'Sign out',
    comingSoon: 'This module is coming soon.',
  },
  gocode: {
    title: 'GoCode',
    loading: 'Loading GoCode…',
    emptyTracks: 'Nothing to explore yet',
    emptySubmissions: 'No submissions yet — start coding to see them here.',
  },
} as const;

export type AppResources = typeof en;
