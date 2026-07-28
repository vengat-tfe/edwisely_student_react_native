/* eslint-disable @typescript-eslint/no-empty-object-type -- empty `extends` interfaces are the
   intentional, idiomatic way to re-expose the JSX namespace by delegating to React.JSX. */
// React 19 migration shim.
//
// `@types/react` v19 removed the GLOBAL `JSX` namespace — it now lives at `React.JSX`. This
// codebase annotates every component's return type as `: JSX.Element` (the project convention),
// so without this shim ~700 files fail with "TS2503: Cannot find namespace 'JSX'".
//
// Rather than rewrite every file to `React.JSX.Element` (which would also force a React import
// into files that don't need one), we re-expose the global `JSX` namespace here, delegating to
// `React.JSX`. One file, zero churn, identical semantics.
import type * as React from 'react';

declare global {
  namespace JSX {
    type ElementType = React.JSX.ElementType;
    interface Element extends React.JSX.Element {}
    interface ElementClass extends React.JSX.ElementClass {}
    interface ElementAttributesProperty extends React.JSX.ElementAttributesProperty {}
    interface ElementChildrenAttribute extends React.JSX.ElementChildrenAttribute {}
    type LibraryManagedAttributes<C, P> = React.JSX.LibraryManagedAttributes<C, P>;
    interface IntrinsicAttributes extends React.JSX.IntrinsicAttributes {}
    interface IntrinsicClassAttributes<T> extends React.JSX.IntrinsicClassAttributes<T> {}
    interface IntrinsicElements extends React.JSX.IntrinsicElements {}
  }
}
