// In-app spreadsheet preview (QA #35) — Excel / CSV / ODS read ON THE DEVICE with SheetJS, same as
// the web (which renders each sheet with `sheet_to_html` instead of an online viewer). Both online
// viewers (Office embed, then Google gview) failed to open the class materials on iOS + Android.
//   download to cache → read as base64 → XLSX.read → one HTML table per sheet → static WebView
// Sheet tabs when the workbook has more than one sheet; long sheets are capped (web parity) with a
// "download to see the rest" note. Any failure → the screen's "Open externally" fallback.
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as FileSystem from 'expo-file-system';
import { WebView } from 'react-native-webview';

import { Touchable } from '@core/components';

import { C, FONTS, T } from '../theme';
import { fileNameOf } from '../utils';

type XlsxModule = typeof import('xlsx');

/** Rows rendered per sheet — beyond this the WebView gets slow on low-end phones. */
const MAX_ROWS = 500;

interface SheetPage {
  label: string;
  html: string;
}

const PAGE_CSS = `
  body{margin:0;padding:12px;background:#fff;color:#161614;
    font-family:-apple-system,Roboto,'Segoe UI',sans-serif;font-size:13px}
  table{border-collapse:collapse}
  td,th{border:1px solid #E7E3DB;padding:6px 8px;white-space:nowrap;vertical-align:top}
  tr:first-child td{background:#F4F1EB;font-weight:600}
  .note{color:#6A6A65;font-size:12px;margin:12px 0 0}`;

const page = (body: string): string =>
  `<!doctype html><html><head><meta charset="utf-8">` +
  `<meta name="viewport" content="width=device-width,initial-scale=1">` +
  `<style>${PAGE_CSS}</style></head><body>${body}</body></html>`;

/** One sheet → a full HTML page (first MAX_ROWS rows). sheet_to_html escapes cell text. */
const sheetPage = (X: XlsxModule, ws: import('xlsx').WorkSheet): string => {
  const ref = ws['!ref'];
  if (!ref) return page('<p class="note">This sheet is empty.</p>');
  const range = X.utils.decode_range(ref);
  const rows = range.e.r - range.s.r + 1;
  const capped =
    rows > MAX_ROWS
      ? {
          ...ws,
          '!ref': X.utils.encode_range({
            s: range.s,
            e: { r: range.s.r + MAX_ROWS - 1, c: range.e.c },
          }),
        }
      : ws;
  const table = /<table[\s\S]*<\/table>/.exec(X.utils.sheet_to_html(capped))?.[0] ?? '';
  const note =
    rows > MAX_ROWS
      ? `<p class="note">Showing the first ${MAX_ROWS} of ${rows} rows. Download the file to see the rest.</p>`
      : '';
  return page(table + note);
};

const loadWorkbook = async (url: string): Promise<SheetPage[]> => {
  // Lazy: SheetJS is large — only evaluated when a spreadsheet is actually opened.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const X = require('xlsx') as XlsxModule;
  const local =
    FileSystem.cacheDirectory + 'lc-sheet-' + (fileNameOf(url).replace(/[^\w.-]+/g, '_') || 'file');
  const dl = await FileSystem.downloadAsync(url, local);
  if (dl.status >= 400) throw new Error(`HTTP ${dl.status}`);
  const b64 = await FileSystem.readAsStringAsync(dl.uri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  const wb = X.read(b64, { type: 'base64', cellDates: true });
  const pages = wb.SheetNames.map((n) => ({ label: n, html: sheetPage(X, wb.Sheets[n]!) }));
  if (pages.length === 0) throw new Error('no sheets');
  return pages;
};

export const SheetPreview = ({
  url,
  onError,
}: {
  url: string;
  onError: () => void;
}): JSX.Element => {
  const [pages, setPages] = useState<SheetPage[] | null>(null);
  const [active, setActive] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setPages(null);
    setActive(0);
    loadWorkbook(url)
      .then((p) => {
        if (!cancelled) setPages(p);
      })
      .catch(() => {
        if (!cancelled) onError();
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- onError is a parent setter; reload only on url
  }, [url]);

  // Stable WebView source per sheet — an inline object would reload the page on every re-render.
  const html = pages?.[active]?.html;
  const source = useMemo(() => (html ? { html } : null), [html]);

  if (!pages || !source) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={C.plum.solid} />
        <Text style={styles.loading}>Loading preview…</Text>
      </View>
    );
  }

  return (
    <View style={styles.fill}>
      {pages.length > 1 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.tabs}
          contentContainerStyle={styles.tabsContent}
        >
          {pages.map((p, i) => {
            const on = i === active;
            return (
              <Touchable
                key={`${p.label}-${i}`}
                accessibilityLabel={p.label}
                onPress={() => setActive(i)}
                style={[styles.tab, on ? styles.tabOn : null]}
              >
                <Text style={[styles.tabText, on ? styles.tabTextOn : null]} numberOfLines={1}>
                  {p.label}
                </Text>
              </Touchable>
            );
          })}
        </ScrollView>
      ) : null}
      <WebView
        source={source}
        originWhitelist={['*']}
        // Static table only — no script needed, so none is allowed to run.
        javaScriptEnabled={false}
        style={styles.fill}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#fff' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  loading: { fontSize: 13, fontFamily: FONTS.sans, color: T.muted },
  tabs: {
    flexGrow: 0,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  tabsContent: { paddingHorizontal: 10, paddingVertical: 8, gap: 4 },
  tab: { paddingVertical: 5, paddingHorizontal: 12, borderRadius: 8 },
  tabOn: { backgroundColor: T.surfaceAlt },
  tabText: { fontSize: 12.5, fontFamily: FONTS.sansMedium, color: T.muted },
  tabTextOn: { fontFamily: FONTS.sansBold, color: T.ink },
});
