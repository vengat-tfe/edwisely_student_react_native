// Term filter helper shared by MeetingCard/screens (prototype's termLabel()).
import { TERMS } from '../services/mentoringApi';
import type { Term } from '../types';

export { TERMS };

export const termLabel = (id: string): string => TERMS.find((t: Term) => t.id === id)?.label ?? '';
