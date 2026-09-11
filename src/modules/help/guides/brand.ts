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
  /** Institution / product name, natural case, e.g. "Edwisely" (any AI ".ai" suffix stripped). */
  name: string;
  /** Whether this brand uses AI branding — drives the ".AI" product suffix. Data toggle:
   *  a brand opts in via a ".ai" display name (see @core/config/brandStrings). */
  ai: boolean;
}

export const DEFAULT_BRAND: Brand = { name: 'Edwisely', ai: true };

/** The product form of a brand — the name plus ".AI" for AI brands, else the plain name. */
export function brandProduct(b: Brand): string {
  return b.ai ? `${b.name}.AI` : b.name;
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
