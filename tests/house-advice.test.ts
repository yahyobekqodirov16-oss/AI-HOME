import { describe, expect, it } from 'vitest';
import { adviceFor } from '../shared/house-advice.js';
import { mistakes } from '../shared/house-check.js';
import { addRoom, setCount } from '../shared/house-edit.js';
import { houseInput, makeHouse, type House, type HouseInput } from '../shared/house-maker.js';

const made = (input: HouseInput): House => makeHouse(houseInput.parse(JSON.parse(JSON.stringify(input))))!;
const base: HouseInput = { plotLength: 40, plotWidth: 25, storeys: 1, bedrooms: 3, front: 'zamonaviy' };

describe('what the program advises', () => {
  it('says nothing about bathrooms in a house of its own making', () => {
    expect(adviceFor(made(base)).filter((a) => a.id.startsWith('hammom'))).toEqual([]);
  });
  it('asks for a second bathroom when many bedrooms share one, and one press adds it', () => {
    const edit = setCount(made(base), 'bedroom', 6);
    expect(edit).not.toBeNull();
    const crowded = made({ ...base, ...edit });
    const advice = adviceFor(crowded).find((a) => a.fix && /hammom/i.test(a.text));
    expect(advice).toBeDefined();
    const better = made({ ...crowded.input, ...advice!.fix!.edit });
    expect(mistakes(better)).toEqual([]);
    expect(adviceFor(better).some((a) => a.id === advice!.id)).toBe(false);
  });
  it.each(['l-ong', 'l-chap', 'u', 't'] as const)('every repair leaves a house without mistakes: %s', (shape) => {
    for (const storeys of [1, 2] as const) {
      let house = made({ ...base, shape, storeys });
      const more = addRoom(house, 0, 'top', 'bedroom');
      if (more) house = made({ ...house.input, ...more });
      for (const advice of adviceFor(house)) {
        if (!advice.fix) continue;
        const better = made({ ...house.input, ...advice.fix.edit });
        expect(mistakes(better)).toEqual([]);
        expect(adviceFor(better).some((a) => a.id === advice.id)).toBe(false);
      }
    }
  });
});
