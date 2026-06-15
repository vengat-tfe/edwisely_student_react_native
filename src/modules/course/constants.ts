// Module constants. TEST_SUBJECT is a temporary placeholder until a real
// "list my subjects" endpoint provides the IDs per course — there is no courses-list
// API in the handoff yet, and getProfile does not carry subject IDs. Values are the
// Postman sample subject for the test env. 🔧 Replace with the real per-course IDs.
import type { SubjectRef } from './types';

export const TEST_SUBJECT: SubjectRef = {
  csmId: 40404,
  sectionId: 1724,
  accountId: 9135,
};
