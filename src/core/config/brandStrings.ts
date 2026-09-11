/**
 * Brand display strings — the ONE place the app derives product / AI branding
 * from the active brand's `login.displayName`.
 *
 * The whole toggle is DATA: a brand opts into AI branding purely by ending its
 * display name in ".ai" (e.g. 'Edwisely.ai'); a plain name (e.g. 'Rmk', 'SAIL')
 * turns it off. There are NO code branches per brand — flip it in
 * brands/<id>/flavor.config.ts and every string below follows.
 *
 * Consume these instead of re-deriving (never append ".ai" yourself — that is
 * how the old double-append ".ai.ai" / prose-leak bugs happened):
 *   - PRODUCT_NAME  logo / product lockup      'EDWISELY.ai' | 'Rmk'
 *   - BRAND_NAME    prose actor, natural case  'Edwisely'    | 'Rmk'
 *   - AI_BRAND      kicker label, uppercase    'EDWISELY'    | 'RMK'
 *   - AI_LABEL      "<brand> AI" or plain name 'EDWISELY AI' | 'Rmk'
 *   - AI_ENABLED    gate to hide/adjust AI wording entirely
 *   - BRAND_LETTER  first glyph for the logo box
 */
import { flavorConfig } from '@brand';

const DISPLAY_NAME = flavorConfig.login.displayName;

/** True when the brand opted into AI branding by ending its display name in ".ai". */
export const AI_ENABLED = /\.ai$/i.test(DISPLAY_NAME);

/** Brand name as authored, minus any trailing ".ai" — for prose ("Plan with Edwisely"). */
export const BRAND_NAME = DISPLAY_NAME.split('.')[0] ?? DISPLAY_NAME;

/** Uppercased brand name — for kicker / eyebrow labels. */
export const AI_BRAND = BRAND_NAME.toUpperCase();

/**
 * AI feature label. AI brands read "<BRAND> AI"; a non-AI brand falls back to the
 * plain (natural-case) brand name — never empty, never hidden.
 */
export const AI_LABEL = AI_ENABLED ? `${AI_BRAND} AI` : BRAND_NAME;

/**
 * Product / logo form: the display name AS AUTHORED (natural case), e.g.
 * 'Edwisely.ai', 'Rmk', 'SAIL', 'CVR.ai'. Never force-appends ".ai".
 * (The login hero uppercases the pre-dot segment itself — see LoginScreen.)
 */
export const PRODUCT_NAME = DISPLAY_NAME;

/** First letter for the logo box. */
export const BRAND_LETTER = BRAND_NAME.charAt(0).toUpperCase();
