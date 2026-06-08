import { useDispatch, useSelector, type TypedUseSelectorHook } from 'react-redux';

import type { AppDispatch, RootState } from './index';

/**
 * Typed Redux hooks + types — MODULES import from here (`@store/hooks`), NOT from
 * `@store`. This file only loads react-redux at runtime (the type import is erased),
 * so it does NOT create the store -> rootReducer -> modules import cycle.
 */
export const useAppDispatch = (): AppDispatch => useDispatch<AppDispatch>();
export const useAppSelector: TypedUseSelectorHook<RootState> = useSelector;

export type { RootState, AppDispatch } from './index';
