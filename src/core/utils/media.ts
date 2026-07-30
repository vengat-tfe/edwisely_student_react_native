// Normalizes image URLs that a native <Image> / react-native-render-html can't load
// directly. Today this handles Google Drive SHARE links: a `.../file/d/<id>/view` or
// `?id=<id>` URL points at Drive's HTML VIEWER page, not the image bytes, so <Image>
// renders nothing (the root cause of "beside" images not appearing for students).
// We rewrite those to Drive's `thumbnail` endpoint, which reliably returns the actual
// image for a publicly-shared file. Any non-Drive URL (S3 / CDN / plain http) passes
// through untouched — so this is safe to apply blanket-wide and new image sources are
// unaffected.
//
// This is the ONE place image-URL quirks are fixed. Apply it at every seam that hands a
// URL to a native image (API mappers for `*_img` fields, and RichHtml for editor <img>).
const DRIVE_HOST = /(?:drive|docs)\.google\.com/i;

/** Pull the Drive file id out of any of Drive's URL shapes, or null if it isn't one. */
const extractDriveId = (url: string): string | null => {
  const byPath = url.match(/\/file\/d\/([^/?#]+)/);
  if (byPath?.[1]) return byPath[1];
  const byQuery = url.match(/[?&]id=([^&#]+)/);
  if (byQuery?.[1]) return byQuery[1];
  return null;
};

/** Drive's direct thumbnail endpoint — returns image bytes for a public file (unlike the
 *  `/view` share page). `sz=w1600` is large enough for exam diagrams while staying light. */
const driveDirect = (id: string): string => `https://drive.google.com/thumbnail?id=${id}&sz=w1600`;

/**
 * Convert an image URL into one a native <Image> can actually render.
 * - Google Drive share/view links → direct thumbnail URL.
 * - Already-direct Drive URLs (`/thumbnail?`, `/uc?`) and every non-Drive URL → unchanged.
 * Returns null only for a falsy input (so it slots straight into `string | null` fields).
 */
export const toDirectImageUrl = (url: string | null | undefined): string | null => {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed || !DRIVE_HOST.test(trimmed)) return trimmed || null;
  if (/\/(?:thumbnail|uc)\?/.test(trimmed)) return trimmed; // already a direct endpoint
  const id = extractDriveId(trimmed);
  return id ? driveDirect(id) : trimmed;
};

/**
 * Rewrite every `<img src="…">` inside an HTML string through toDirectImageUrl, so faculty
 * Drive images embedded in rich content render too. Non-img markup is left exactly as-is.
 */
export const rewriteHtmlImageUrls = (html: string): string =>
  html.replace(
    /(<img[^>]*\bsrc=")([^"]+)(")/gi,
    (whole, pre: string, src: string, post: string) => {
      const direct = toDirectImageUrl(src);
      return direct ? `${pre}${direct}${post}` : whole;
    },
  );
