import { Font, StyleSheet } from '@react-pdf/renderer';
import { fileURLToPath } from 'node:url';

// Plain createElement: the Vercel builder does not follow imports into .tsx files.
Font.register({
  family: 'Noto Sans',
  fonts: [
    { src: fileURLToPath(new URL('./fonts/NotoSans-Regular.ttf', import.meta.url)) },
    { src: fileURLToPath(new URL('./fonts/NotoSans-Bold.ttf', import.meta.url)), fontWeight: 700 },
  ],
});
// Uzbek has no hyphenation rules here; break only between words.
Font.registerHyphenationCallback((word) => [word]);

export const ink = '#1f2a30';
export const muted = '#5f6b72';
export const rule = '#d9dee1';
export const warn = '#9a3b12';
export const s = StyleSheet.create({
  page: {
    fontFamily: 'Noto Sans',
    fontSize: 9,
    color: ink,
    paddingTop: 36,
    paddingBottom: 48,
    paddingHorizontal: 36,
  },
  // Not on the page: with a line height there, texts with a page number are not printed.
  body: { fontSize: 9, lineHeight: 1.4 },
  title: { fontSize: 22, fontWeight: 700, lineHeight: 1.2 },
  h2: { fontSize: 13, fontWeight: 700, marginTop: 15, marginBottom: 5 },
  muted: { color: muted },
  row: { flexDirection: 'row' },
  cellRow: { flexDirection: 'row', borderBottomWidth: 0.5, borderBottomColor: rule, paddingVertical: 3 },
  head: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: ink, paddingBottom: 3, fontWeight: 700 },
  num: { textAlign: 'right' },
  demo: { backgroundColor: '#fdeee4', color: warn, padding: 8, marginTop: 12, fontWeight: 700 },
  footer: {
    position: 'absolute',
    bottom: 22,
    left: 36,
    right: 36,
    flexDirection: 'row',
    justifyContent: 'space-between',
    fontSize: 7.5,
    color: muted,
  },
});
