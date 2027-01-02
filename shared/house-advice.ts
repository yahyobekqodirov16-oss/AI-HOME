/** What the program itself advises: how the house can be better, each with one tap where the program can do it. */
import { metres } from './drawing.js';
import { formatNumber } from './format.js';
import { addRoom, changeGap, setCount, setDepth, setWidth, setWindows, shiftRoom, windowCount, type HouseEdit } from './house-edit.js';
import { makeHouse, type House } from './house-maker.js';
import { LIGHT, gapsOf, roomChecks } from './house-norms.js';

export interface Advice {
  id: string;
  text: string;
  why: string;
  fix?: { name: string; edit: HouseEdit };
}
const small = (name: string) => name.charAt(0).toLowerCase() + name.slice(1);

export function adviceFor(house: House): Advice[] {
  if (house.input.room) return [];
  const list: Advice[] = [];
  const rooms = house.floors.flatMap((f, level) => f.rooms.map((room) => ({ room, level })));
  const count = (use: string) => rooms.filter((x) => x.room.use === use).length;
  const add = (advice: Omit<Advice, 'fix'>, name?: string, edit?: HouseEdit | null) => list.push({ ...advice, ...(name && edit && { fix: { name, edit } }) });

  if (!count('kitchen')) add({ id: 'oshxona', text: 'Uyda oshxona yo‘q', why: 'Suv, kanalizatsiya va mo‘ri shu xonaga qarab hisoblanadi.' }, 'Oshxona qo‘shish', addRoom(house, 0, 'bottom', 'kitchen') ?? addRoom(house, 0, 'top', 'kitchen'));
  if (!count('bathroom')) add({ id: 'hammom', text: 'Uyda hammom yo‘q', why: 'Me’yor bo‘yicha har uyda hammom va hojatxona bo‘ladi.' }, 'Hammom qo‘shish', setCount(house, 'bathroom', 1));
  if (!count('living')) add({ id: 'mehmon', text: 'Mehmonxona yo‘q', why: 'Oila yig‘iladigan va mehmon kutiladigan xona, me’yorda kamida 16 m².' }, 'Mehmonxona qo‘shish', addRoom(house, 0, 'bottom', 'living') ?? addRoom(house, 0, 'top', 'living'));
  const [beds, baths] = [count('bedroom'), count('bathroom')];
  if (baths && beds > baths * 3) add({ id: 'kam-hammom', text: `${beds} ta yotoqxonaga ${baths} ta hammom kamlik qiladi`, why: 'Ertalab navbat bo‘lmasligi uchun 2–3 yotoqxonaga bitta hammom qulay.' }, 'Yana hammom qo‘shish', setCount(house, 'bathroom', baths + 1));

  // Too little light, too narrow, too small.
  for (const check of roomChecks(house)) {
    if (check.fits) continue;
    const { room, level } = rooms.find((x) => x.room.id === check.id)!;
    const better = (edit: HouseEdit | null): HouseEdit | null => {
      const next = edit && makeHouse({ ...house.input, ...edit });
      return next && roomChecks(next).find((c) => c.id === check.id)?.fits ? edit : null;
    };
    if (check.light !== null && check.light > LIGHT) {
      const [window] = gapsOf(house.floors[level]!, room).filter((g) => g.kind === 'window');
      const wide = window && [300, 600, 900, 1200].reduce<HouseEdit | null>((found, by) => found ?? better(changeGap(house, window.id, { width: window.width + by })), null);
      const more = wide ? null : better(setWindows(house, room.id, windowCount(house, room.id) + 1));
      add({ id: `yorug-${room.id}`, text: `${room.name}: yorug‘lik kam`, why: `Deraza maydoni polning kamida 1/${LIGHT} qismi bo‘lsin, hozir 1/${formatNumber(check.light, 0)}.` }, more ? 'Yana deraza qo‘yish' : 'Derazani kengaytirish', wide || more);
      continue;
    }
    const thin = check.leastWidth !== null && check.width < check.leastWidth;
    const wanted = check.leastArea ? Math.ceil((check.leastArea * 1e6) / room.d / 50) * 50 : 0;
    const edit = better(setWidth(house, level, room.id, Math.max(wanted, check.leastWidth ?? 0))) ?? better(setDepth(house, room.id, Math.ceil(((check.leastArea ?? 0) * 1e6) / room.w / 50) * 50));
    add({ id: `kichik-${room.id}`, text: `${room.name} ${thin ? 'tor' : 'kichik'}`, why: thin ? `Eni ${metres(check.width)} m, me’yorda kamida ${metres(check.leastWidth ?? 0)} m.` : `Maydoni ${formatNumber(check.area, 1)} m², me’yorda kamida ${formatNumber(check.leastArea ?? 0, 0)} m².` }, 'Kattalashtirish', edit);
  }

  // Water pipes go straight down.
  const upper = house.floors[1];
  for (const { bath, under } of overHeads(house)) add({ id: `ustida-${bath.id}`, text: `${bath.name} ${small(under.name)} ustida turibdi`, why: 'Quvur shovqini va suv o‘tish xavfi bor. Hammom hammom yoki oshxona ustida bo‘lgani ma’qul.' }, 'Joyini almashtirish', movedOff(house, bath.id));
  // A low sill upstairs.
  const low = upper?.gaps.filter((g) => g.kind === 'window' && g.sill < 900) ?? [];
  if (low.length) add({ id: 'past', text: `2-qavatda ${low.length} ta deraza polga yaqin`, why: 'Pastki cheti 0,9 m dan past bo‘lsa, bola yiqilmasligi uchun to‘siq shart (205-band). To‘siq narxini ham hisobga oling.' });
  return list;
}
/** Bathrooms of the upper storey that stand over a room where people live. */
function overHeads(house: House) {
  const [ground, upper] = house.floors;
  if (!ground || !upper) return [];
  return upper.rooms.filter((r) => r.use === 'bathroom').flatMap((bath) => {
    const under = ground.rooms.find((r) => ['bedroom', 'living', 'office'].includes(r.use) && r.x < bath.x + bath.w - 300 && r.x + r.w > bath.x + 300 && r.y < bath.y + bath.d - 300 && r.y + r.d > bath.y + 300);
    return under ? [{ bath, under }] : [];
  });
}
/** Another place in its storey where the bathroom stands over nobody's head. */
function movedOff(house: House, id: string): HouseEdit | null {
  for (const way of ['chap', 'ong', 'narigi'] as const) {
    let now = house;
    for (let i = 0; i < (way === 'narigi' ? 1 : 4); i++) {
      const edit: HouseEdit | null = shiftRoom(now, id, way);
      const next: House | null = edit && makeHouse({ ...now.input, ...edit });
      if (!next) break;
      now = next;
      if (!overHeads(now).some((x) => x.bath.id === id)) return now.input.free ? { free: now.input.free, gaps: now.input.gaps } : { rooms: now.input.rooms, wide: now.input.wide };
    }
  }
  return null;
}
