// brand.ts — dynamic product / assistant branding.
//
// The product name is populated per college and defaults to Edwisely. Guide
// content never hard-codes the name; it uses two tokens that are substituted
// at render time:
//
//   {{brand}} → the product, e.g. "Edwisely.AI"   (used in eyebrow + footer)
//   {{ai}}    → the assistant name, e.g. "Edwisely" (used in body references)
//
// To brand for a college, pass a Brand to the renderer (web: the `brand` prop
// on DocRenderer; print: the BRAND_NAME env). Everything else follows.
import type { GuideDoc } from './types';

export interface Brand {
  /** Institution / product name, e.g. "Edwisely". Rendered with a ".AI" suffix as the product. */
  name: string;
}

export const DEFAULT_BRAND: Brand = { name: 'Edwisely' };

/** The product form of a brand — always the name followed by ".AI". */
export function brandProduct(b: Brand): string {
  return `${b.name}.AI`;
}

function subStr(s: string, b: Brand): string {
  return s.split('{{brand}}').join(brandProduct(b)).split('{{ai}}').join(b.name);
}

function deep<T>(v: T, b: Brand): T {
  if (typeof v === 'string') return subStr(v, b) as unknown as T;
  if (Array.isArray(v)) return v.map((x) => deep(x, b)) as unknown as T;
  if (v && typeof v === 'object') {
    const o: Record<string, unknown> = {};
    for (const k in v as Record<string, unknown>) {
      o[k] = deep((v as Record<string, unknown>)[k], b);
    }
    return o as unknown as T;
  }
  return v;
}

/** Return a copy of the doc with brand tokens replaced for the given college brand. */
export function applyBrand(doc: GuideDoc, brand: Brand = DEFAULT_BRAND): GuideDoc {
  return deep(doc, brand);
}
