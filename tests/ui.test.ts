import { describe, expect, it, vi } from 'vitest';
import { formatShort } from '../shared/format.js';
import { readFileSync } from 'node:fs';
import { Trail, parentOf } from '../src/lib/back.js';
import { usualCity } from '../src/lib/city.js';
import { panelAddress } from '../src/lib/panel.js';
import { toMetres } from '../src/lib/sizes.js';
import { HOUSE_STEPS, nextStep } from '../src/lib/steps.js';

const plain = (text: string) => text.replace(/\u00a0/g, ' ');

describe('app helpers', () => {
  it('has a real screen behind every back button', () => {
    const app = ['App', 'Sections'].map((name) => readFileSync(new URL(`../src/${name}.tsx`, import.meta.url), 'utf8')).join('\n');
    // The nested addresses are written in full here, as the router joins them.
    const open: string[] = [];
    const all: string[] = ['/'];
    for (const [, tag, path, closed] of app.matchAll(/<Route(?=[\s>])((?:\s+path="([^"]*)")?[^\n]*?)(\/?)>\n|<\/Route>/g)) {
      if (tag === undefined) open.pop();
      else {
        const full = `${open.at(-1) ?? ''}${path?.startsWith('/') ? path : path ? `/${path}` : ''}`;
        if (path !== '*') all.push(full || '/');
        if (!closed) open.push(full);
      }
    }
    expect(all.length).toBeGreaterThan(50);
    const known = all.map((p) => new RegExp(`^${p.replace(/:\w+/g, '[^/]+')}$`));
    for (const path of all) {
      const at = path.replace(/:\w+/g, 'x');
      const parent = parentOf(at).split('?')[0]!;
      expect(known.some((k) => k.test(parent)), `${at} -> ${parent}`).toBe(true);
    }
  });
  it('opens only sections of the app over the chat', () => {
    expect(panelAddress('?och=%2Fhouse%2Fplan')).toBe('/house/plan');
    for (const bad of ['', '?och=', '?och=//x.uz', '?och=https://x.uz', '?och=/chat', '?och=/admin/leads']) expect(panelAddress(bad), bad).toBeNull();
  });
  it('returns to the section a screen was opened from', () => {
    const trail = new Trail();
    trail.opened('/house/materials', '/materials');
    trail.opened('/materials', '/materials/sement');
    trail.opened('/materials/sement', '/tools/calc/beton');
    expect(trail.back('/tools/calc/beton', '')).toBe('/materials/sement');
    expect(trail.back('/materials/sement', '')).toBe('/materials');
    expect(trail.cameFrom('/materials')).toBe('/house/materials');
    expect(trail.back('/materials', '')).toBe('/house/materials');
    // Next time from its own list.
    trail.opened('/tools/calc', '/tools/calc/beton');
    expect(trail.back('/tools/calc/beton', '')).toBe('/tools/calc');
    // Questions first, then the house the bathroom belongs to.
    trail.opened('/house', '/new');
    trail.opened('/new', '/new?step=2');
    expect(trail.back('/new', '?step=2')).toBe('/new?step=1');
    expect(trail.back('/new', '?step=1')).toBe('/house');
    // There and back by the page's own buttons makes no circle.
    trail.opened('/room/oshxona', '/start');
    trail.opened('/start', '/room/oshxona');
    expect(trail.back('/room/oshxona', '')).toBe('/start/interior');
    trail.opened('/house/materials', '/materials');
    trail.restart();
    expect(trail.cameFrom('/materials')).toBeUndefined();
  });
  it('takes changes of the house back one by one', async () => {
    const { EMPTY_HOUSE, canUndoHouse, changeHouse, savedHouse, undoHouse } = await import('../src/lib/house.js');
    const clock = vi.spyOn(Date, 'now');
    clock.mockReturnValue(1000);
    changeHouse({ ...EMPTY_HOUSE, bedrooms: 4 });
    // At once after the first, as on a slider: the same change.
    clock.mockReturnValue(1200);
    changeHouse({ ...EMPTY_HOUSE, bedrooms: 2 });
    clock.mockReturnValue(9000);
    changeHouse({ ...EMPTY_HOUSE, bedrooms: 2, front: 'milliy', at: 'plot' });
    clock.mockRestore();
    undoHouse();
    expect(savedHouse()).toMatchObject({ bedrooms: 2, front: 'zamonaviy', at: 'plot' });
    undoHouse();
    expect(savedHouse().bedrooms).toBe(3);
    expect(canUndoHouse()).toBe(false);
  });
  it('leads through the same five steps, and first to what the customer came for', () => {
    expect(HOUSE_STEPS.map((s) => s.id)).toEqual(['size', 'rooms', 'front', 'plot', 'catalog']);
    expect(nextStep('size', 'hovli')?.id).toBe('plot');
    expect(nextStep('rooms')?.id).toBe('front');
    expect(nextStep('catalog')).toBeUndefined();
  });
  it('goes one screen back, and one question back inside the questions', () => {
    expect(parentOf('/new')).toBe('/catalogs');
    expect(parentOf('/new', '?step=3')).toBe('/new?step=2');
    expect(parentOf('/new', '?step=1')).toBe('/catalogs');
    expect(parentOf('/projects/a')).toBe('/catalogs');
    expect(parentOf('/catalogs')).toBe('/start/interior');
    expect(parentOf('/building/garaj')).toBe('/start/building');
    expect(parentOf('/start', '?goal=uy')).toBe('/start');
    expect(parentOf('/house/plan')).toBe('/house');
    expect(parentOf('/house/new')).toBe('/start');
    expect(parentOf('/house/edit', '?step=2')).toBe('/house/edit?step=1');
    expect(parentOf('/tools/calc/beton')).toBe('/tools/calc');
    expect(parentOf('/admin/leads/x/project')).toBe('/admin/leads');
    expect(parentOf('/admin/leads/x/project/materials')).toBe('/admin/leads/x/project');
    expect(parentOf('/projects/a/materials')).toBe('/projects/a');
    expect(parentOf('/projects/a/edit', '?step=2')).toBe('/projects/a/edit?step=1');
    expect(parentOf('/admin/shops/b/import')).toBe('/admin/shops/b');
    expect(parentOf('/admin')).toBe('/');
  });
  it('reads metres with a comma, and centimetres', () => {
    expect(toMetres('2,5')).toBe(2.5);
    expect(toMetres(' 1.7 ')).toBe(1.7);
    expect(toMetres('250')).toBe(2.5);
    expect(toMetres('25')).toBe(25);
    expect(toMetres('')).toBeNaN();
    expect(toMetres('abc')).toBeNaN();
  });
  it('starts with a city that has real shops', () => {
    const demo = { name: 'Namuna shahar', isDemo: true };
    expect(usualCity([demo, { name: 'Farg‘ona', isDemo: false }])).toBe('Farg‘ona');
    expect(usualCity([demo])).toBe('Namuna shahar');
    expect(usualCity([])).toBe('');
  });
  it('shortens millions and keeps small sums exact', () => {
    expect(plain(formatShort({ min: 21_297_000, max: 27_913_000 }))).toBe('21,3 – 27,9 mln so‘m');
    expect(plain(formatShort({ min: 16_010_000, max: 16_020_000 }))).toBe('16 mln so‘m');
    expect(plain(formatShort({ min: 450_000, max: 900_000 }))).toBe('450 000 – 900 000 so‘m');
  });
});
