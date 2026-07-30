// Loads the vendored Froala engine (JS + CSS) that ships inside the app bundle as
// `.txt` assets (see metro.config.js — `.txt` is registered as an asset extension).
// Reading them at runtime and inlining into the WebView page means the editor works
// fully offline with no CDN dependency. The read is memoized so the ~1.3 MB JS is
// only pulled off disk once per app session, however many editors mount.
/* eslint-disable @typescript-eslint/no-require-imports */
import { Asset } from 'expo-asset';
import * as FileSystem from 'expo-file-system';

// Static requires — Metro resolves these to bundled assets at build time (matches
// the require() convention used by @core/theme fonts.ts for .ttf assets).
const FROALA_JS_MODULE = require('./assets/froala.pkgd.min.js.txt');
const FROALA_CSS_MODULE = require('./assets/froala.combined.css.txt');

export interface FroalaAssets {
  js: string;
  css: string;
}

let cache: Promise<FroalaAssets> | null = null;

async function readAsset(mod: number): Promise<string> {
  const asset = Asset.fromModule(mod);
  // Copies the bundled asset to a readable file:// localUri (dev + release, native).
  await asset.downloadAsync();
  const uri = asset.localUri ?? asset.uri;
  return FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.UTF8 });
}

/** Read + memoize the vendored Froala JS/CSS. Rejects if an asset can't be read. */
export function loadFroalaAssets(): Promise<FroalaAssets> {
  if (!cache) {
    cache = (async () => {
      const [js, css] = await Promise.all([
        readAsset(FROALA_JS_MODULE),
        readAsset(FROALA_CSS_MODULE),
      ]);
      return { js, css };
    })().catch((err) => {
      // Don't cache a failure — allow a later retry (e.g. transient FS error).
      cache = null;
      throw err;
    });
  }
  return cache;
}
