import { createNavigationContainerRef } from '@react-navigation/native';

import type { RootStackParamList } from './types';

/** Imperative navigation for non-component code (e.g. the api unauthorized seam). */
export const navigationRef = createNavigationContainerRef<RootStackParamList>();

export function navigate<Name extends keyof RootStackParamList>(
  name: Name,
  params?: RootStackParamList[Name],
): void {
  if (navigationRef.isReady()) {
    // Loosened: navigate's overloads can't infer a dynamic key + params pair.
    (navigationRef.navigate as (n: string, p?: object) => void)(name, params);
  }
}

export function resetTo<Name extends keyof RootStackParamList>(name: Name): void {
  if (navigationRef.isReady()) {
    navigationRef.reset({ index: 0, routes: [{ name: name as string }] });
  }
}
