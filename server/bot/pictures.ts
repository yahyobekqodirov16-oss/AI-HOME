/** Drawings of a house as pictures for the talk. The same drawings stand in the app and in the PDF. */
import { fileURLToPath } from 'node:url';
import { frontSheet, planSheet, type Ink, type Shape, type Sheet } from '../../shared/drawing.js';
import type { House } from '../../shared/house-maker.js';
import { gardenSheet } from '../../shared/system-drawings.js';
import { INKS } from '../pdf/house.js';

export type HouseView = 'reja' | 'tashqi' | 'hovli';
/** Telegram shows at most 1280 points of a photo, and keeps a little more for a closer look. */
const LONG_SIDE = 1600;
const FONTS = ['Regular', 'Bold'].map((x) => fileURLToPath(new URL(`../pdf/fonts/NotoSans-${x}.ttf`, import.meta.url)));

const color = (ink: Ink | undefined) => (ink ? (INKS[ink] ?? ink) : 'none');
const plain = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
function draw(s: Shape): string {
  if (s.t === 'poly') return `<polygon points="${s.points.map((p) => p.join()).join(' ')}" fill="${color(s.fill)}" stroke="${color(s.stroke)}" stroke-width="${s.width ?? 0}"/>`;
  if (s.t === 'line')
    return `<line x1="${s.x1}" y1="${s.y1}" x2="${s.x2}" y2="${s.y2}" stroke="${color(s.ink)}" stroke-width="${s.width}"${s.dash ? ` stroke-dasharray="${s.width * 6.4} ${s.width * 4.3}"` : ''}/>`;
  if (s.t === 'path') return `<path d="${s.d}" fill="none" stroke="${color(s.ink)}" stroke-width="${s.width}"/>`;
  if (s.t === 'circle') return `<circle cx="${s.x}" cy="${s.y}" r="${s.r}" fill="${color(s.fill)}" stroke="${color(s.stroke)}" stroke-width="${s.width ?? 0}"/>`;
  return `<text x="${s.x}" y="${s.y}" font-family="Noto Sans" font-size="${s.size}" font-weight="${s.bold ? 700 : 400}" fill="${color(s.ink)}" text-anchor="${s.anchor ?? 'middle'}"${s.turned ? ` transform="rotate(-90 ${s.x} ${s.y})"` : ''}>${plain(s.text)}</text>`;
}
async function picture(sheet: Sheet): Promise<Buffer> {
  // Only here: the rest of the bot works without the drawing library too.
  const { Resvg } = await import('@resvg/resvg-js');
  const edge = Math.max(sheet.w, sheet.h) * 0.02;
  const [w, h] = [sheet.w + edge * 2, sheet.h + edge * 2];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${sheet.x - edge} ${sheet.y - edge} ${w} ${h}">${sheet.shapes.map(draw).join('')}</svg>`;
  return new Resvg(svg, {
    background: '#ffffff',
    fitTo: w >= h ? { mode: 'width', value: LONG_SIDE } : { mode: 'height', value: LONG_SIDE },
    font: { fontFiles: FONTS, loadSystemFonts: false, defaultFontFamily: 'Noto Sans' },
  })
    .render()
    .asPng();
}

export async function housePictures(house: House, view: HouseView): Promise<{ name: string; png: Buffer }[]> {
  const sheets = view === 'hovli' ? [gardenSheet(house)] : view === 'tashqi' ? [frontSheet(house, 'old'), frontSheet(house, 'orqa'), frontSheet(house, 'ong')] : house.floors.map((_, i) => planSheet(house, i));
  return Promise.all(sheets.map(async (sheet) => ({ name: sheet.name, png: await picture(sheet) })));
}
