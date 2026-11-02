// Walkthrough videos for Help Center feature cards.
//
// There is no API for these: the videos live in a public S3 bucket and are discovered by
// LISTING it. Uploading a folder is the whole publishing step, so nothing here may assume
// a file name — every key is taken from the listing and files are told apart by extension.
//
//   documentations/student/<college folder>/<feature folder>/<video> + <thumbnail>
//
// A college folder can serve several colleges ("college69,72"), so it is matched by the
// numbers in its name rather than built from the college id. The first matching folder
// wins, and a college with no folder gets no videos — there is no shared fallback set.
//
// Every failure (offline, S3 error, no folder) resolves to an empty index: the Help
// Center must look exactly as it does without videos, never an error.

/** Swap this for a CDN domain later; nothing else changes. */
export const DOCS_MEDIA_BASE = 'https://automated-content-creation.s3.ap-south-1.amazonaws.com';
const ROOT = 'documentations/student/';

const VIDEO_EXT = /\.(mp4|webm|mov|m4v)$/i;
const IMAGE_EXT = /\.(png|jpe?g|webp|avif)$/i;

/** One walkthrough video. `title` is the S3 file name without its extension, which is what
 *  the web labels its tabs with ("Subjective Assessment - Part 1"). */
export interface GuideVideo {
  url: string;
  title: string;
}

export interface GuideMedia {
  /** The first video. Kept so every existing caller works unchanged. */
  video: string;
  /** Thumbnail — absent when the folder has only a video. */
  poster?: string;
  /** Every video in the folder, in natural file-name order. One entry for most guides; a
   *  guide split into parts has several and is shown as tabs. */
  videos: GuideVideo[];
}

export type GuideMediaIndex = Record<string, GuideMedia>;

/** Folder names that don't reduce to the card's own slug. */
const FOLDER_ALIASES: Record<string, string> = {
  objective: 'objective-assessment',
  subjective: 'subjective-assessment',
  coding: 'coding-assessment',
  curiosity: 'curiosity-assessment',
};

// ── name normalisation ────────────────────────────────────────────────────────
export const slugify = (s: string): string =>
  s
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');

export const singularise = (s: string): string => {
  if (s.endsWith('ies')) return `${s.slice(0, -3)}y`;
  if (s.endsWith('s') && !s.endsWith('ss')) return s.slice(0, -1);
  return s;
};

const canonical = (slug: string): string => FOLDER_ALIASES[slug] ?? slug;

/** Every run of digits in a college folder name: "college69, 72" → [69, 72]. */
export const collegeIdsIn = (folder: string): number[] => (folder.match(/\d+/g) ?? []).map(Number);

/** Encodes each path segment on its own — keys carry spaces, commas and parentheses. */
export const encodeKey = (key: string): string => key.split('/').map(encodeURIComponent).join('/');

// ── S3 XML (ListObjectsV2) ────────────────────────────────────────────────────
const decodeXml = (s: string): string =>
  s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');

const allTags = (xml: string, tag: string): string[] =>
  [...xml.matchAll(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'g'))].map((m) =>
    decodeXml(m[1] ?? ''),
  );

const listXml = async (params: Record<string, string>): Promise<string> => {
  const query = Object.entries({ 'list-type': '2', ...params })
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('&');
  const res = await fetch(`${DOCS_MEDIA_BASE}/?${query}`);
  if (!res.ok) throw new Error(`S3 list ${res.status}`);
  return res.text();
};

/** The first college folder whose name lists this college, or null. */
const findCollegeFolder = async (collegeId: number): Promise<string | null> => {
  const xml = await listXml({ prefix: ROOT, delimiter: '/' });
  // CommonPrefixes only — the root's own <Prefix> sits outside them.
  const prefixes = allTags(xml, 'CommonPrefixes').flatMap((block) => allTags(block, 'Prefix'));
  return prefixes.find((p) => collegeIdsIn(p.slice(ROOT.length)).includes(collegeId)) ?? null;
};

const listAllKeys = async (prefix: string): Promise<string[]> => {
  const keys: string[] = [];
  let token: string | undefined;
  do {
    const xml = await listXml(token ? { prefix, 'continuation-token': token } : { prefix });
    allTags(xml, 'Contents').forEach((block) => keys.push(...allTags(block, 'Key')));
    token =
      allTags(xml, 'IsTruncated')[0] === 'true'
        ? allTags(xml, 'NextContinuationToken')[0]
        : undefined;
  } while (token);
  return keys;
};

/** An S3 key → the file name without its extension, which is the label the uploader chose. */
const fileTitle = (key: string): string =>
  decodeURIComponent(key.slice(key.lastIndexOf('/') + 1)).replace(VIDEO_EXT, '');

/** Keys under one college folder → media per feature folder. */
export const buildIndex = (prefix: string, keys: string[]): GuideMediaIndex => {
  // EVERY video in the folder, not just the first: a guide too long for one recording is
  // uploaded as "<name> - Part 1.mp4", "<name> - Part 2.mp4" and the player shows them as
  // tabs, the way the web does. Folders with a single video are unaffected.
  const found: Record<string, { videos: string[]; image?: string }> = {};
  for (const key of keys) {
    const rest = key.slice(prefix.length);
    const slash = rest.indexOf('/');
    if (slash <= 0) continue; // loose file in the college folder
    const folder = rest.slice(0, slash);
    const file = rest.slice(slash + 1);
    if (!file) continue; // folder marker
    const entry = (found[folder] ??= { videos: [] });
    if (VIDEO_EXT.test(file)) entry.videos.push(key);
    if (!entry.image && IMAGE_EXT.test(file)) entry.image = key;
  }
  const index: GuideMediaIndex = {};
  for (const [folder, { videos, image }] of Object.entries(found)) {
    if (videos.length === 0) continue; // a folder without a video shows nothing
    // Natural order so "Part 2" sorts before "Part 10" — S3 returns keys lexicographically,
    // which would not.
    const ordered = [...videos].sort((a, b) =>
      fileTitle(a).localeCompare(fileTitle(b), undefined, { numeric: true, sensitivity: 'base' }),
    );
    const list: GuideVideo[] = ordered.map((key) => ({
      url: `${DOCS_MEDIA_BASE}/${encodeKey(key)}`,
      title: fileTitle(key),
    }));
    index[canonical(slugify(folder))] = {
      video: list[0]!.url,
      videos: list,
      ...(image ? { poster: `${DOCS_MEDIA_BASE}/${encodeKey(image)}` } : {}),
    };
  }
  return index;
};

/** The whole index for a college — empty on any failure or when it has no folder. */
export const fetchGuideMedia = async (collegeId: number): Promise<GuideMediaIndex> => {
  try {
    const prefix = await findCollegeFolder(collegeId);
    if (!prefix) return {};
    return buildIndex(prefix, await listAllKeys(prefix));
  } catch {
    return {};
  }
};

/**
 * A card's video. The title is tried before the guide key on purpose: the registry
 * carries both a faculty and a student key for some features ("Case Studies" must reach
 * student-case-study, not case-study), and the card's own title is what the folder is
 * named after.
 */
export const mediaFor = (
  index: GuideMediaIndex,
  title: string,
  guideKey?: string,
): GuideMedia | undefined => {
  const t = slugify(title);
  const candidates = [t, singularise(t), ...(guideKey ? [guideKey] : [])];
  for (const c of candidates) {
    const hit = index[canonical(c)] ?? index[c];
    if (hit) return hit;
  }
  return undefined;
};
