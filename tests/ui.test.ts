import { describe, expect, it } from 'vitest';
import { formatShort } from '../shared/format.js';
import { parentOf } from '../src/lib/back.js';
import { usualCity } from '../src/lib/city.js';
import { toMetres } from '../src/lib/sizes.js';

const plain = (text: string) => text.replace(/\u00a0/g, ' ');

describe('app helpers', () => {
  it('goes one screen back, and one question back inside the questions', () => {
    expect(parentOf('/new')).toBe('/');
    expect(parentOf('/new', '?step=3')).toBe('/new?step=2');
    expect(parentOf('/new', '?step=1')).toBe('/');
    expect(parentOf('/projects/a')).toBe('/catalogs');
    expect(parentOf('/catalogs')).toBe('/house');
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
