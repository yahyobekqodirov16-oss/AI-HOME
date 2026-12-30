import { useState } from 'react';
import type { HousePdfInput } from '../../../shared/domain.js';
import { api, errorText } from '../../api/client.js';
import { Button } from '../../components/Button.js';
import { Group, Notice, Page, Problem, Segments } from '../../components/ui.js';
import type { StagePicture } from '../../../shared/stage-pictures.js';
import { insidePictures } from '../../lib/house-pictures.js';
import { webApp } from '../../lib/telegram.js';
import { useHouse } from './data.js';

type Part = NonNullable<HousePdfInput['part']>;
const PARTS = [
  ['uy', 'Butun uy'],
  ['interyer', 'Interyer'],
  ['eksteryer', 'Eksteryer'],
] as const satisfies readonly (readonly [Part, string])[];
const INSIDE: Record<Part, readonly (readonly [string, string])[]> = {
  uy: [
    ['Mundarija', 'Bosilsa, o‘sha bet ochiladi'],
    ['Reja, 3D va kesim', 'Umumiy ko‘rinish va xonalar'],
    ['1. Yerning holati', 'Belgilash, tozalash, diagonal'],
    ['2. Xandaq', 'Eni, chuqurligi, tuproq hajmi'],
    ['3. Beton poydevor', 'O‘lchami, beton va armatura'],
    ['4. G‘isht devorlar', 'Qatorlar, g‘isht soni, peremichka'],
    ['5. Belbog‘ va yopma', 'Beton, armatura, oraliqlar'],
    ['6. Tom', 'Qatlamlari yoki stropili, material'],
    ['Har bir xona alohida', 'To‘rtta devor, 3D va pardoz materiali'],
    ['Deraza, eshik, zina, pol yaqindan', 'Har biri alohida betda: 2D, 3D, aniq o‘lcham'],
    ['Fasadlar', 'Har tomonning yuzasi, rangi va materiali'],
    ['Jamlanma', 'Hamma material, uy-joy va zilzila me’yori'],
  ],
  interyer: [
    ['Mundarija va rejalar', 'Xonalar o‘lchami va 3D ko‘rinishi'],
    ['Har bir xona alohida', 'Reja, to‘rtta devor, 3D'],
    ['Deraza, eshik, zina, pol yaqindan', 'Har biri alohida: 2D, 3D, aniq o‘lcham'],
    ['Pardoz materiali', 'Har xonaga va jami'],
  ],
  eksteryer: [
    ['Mundarija va yer', 'Uy joylashuvi, kesim'],
    ['Deraza, kirish eshigi, zina, devor', 'Har biri alohida: 2D, 3D, aniq o‘lcham'],
    ['To‘rt tomondan fasad', 'O‘lcham va balandliklar'],
    ['Material, rang va tom', 'Har tomonning yuzasi va miqdori'],
  ],
};
/** Letters of all pictures together: a request may have 4.3 MB, and the drawings need no picture. */
const ROOM_FOR_PICTURES = 4_000_000;

type State = 'idle' | 'drawing' | 'sending' | 'sent';
export function HouseCatalogPage() {
  const { house, draft } = useHouse();
  const [part, setPart] = useState<Part>(draft.goal === 'tashqi' ? 'eksteryer' : 'uy');
  const [state, setState] = useState<State>('idle');
  const [without3d, setWithout3d] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const busy = state === 'drawing' || state === 'sending';

  async function send() {
    if (busy) return;
    setProblem(null);
    setState('drawing');
    // The drawings are complete without the 3D pictures, for phones that cannot make them. One after another: a phone
    // has memory for few 3D scenes at once.
    const outside = part === 'interyer' ? undefined : await import('../../three/house-outside.js').then((m) => m.outsidePicture(house)).catch(() => undefined);
    const stages: Partial<Record<StagePicture, string>> = part === 'uy' ? await import('../../three/house-stages.js').then((m) => m.stagePictures(house)).catch(() => ({})) : {};
    const details: Record<string, string> = await import('../../three/house-details.js').then((m) => m.detailPictures(house, part)).catch(() => ({}));
    const { inside, rooms } = part === 'eksteryer' ? { inside: [], rooms: {} } : await insidePictures(house).catch(() => ({ inside: [], rooms: {} }));
    let left = ROOM_FOR_PICTURES - (outside?.length ?? 0) - inside.reduce((a, x) => a + x.length, 0);
    const fitting = <T extends Record<string, string>>(list: T): T =>
      Object.fromEntries(Object.entries(list).filter(([, x]) => (left -= x.length) > 0)) as T;
    setWithout3d((part !== 'interyer' && !outside) || (part === 'uy' && !Object.keys(stages).length) || (part !== 'eksteryer' && !inside.length) || !Object.keys(details).length);
    setState('sending');
    try {
      await api.sendHousePdf({ house: house.input, part, ...(outside && { outside }), inside, stages: fitting(stages), details: fitting(details), rooms: fitting(rooms) });
      setState('sent');
    } catch (e) {
      setProblem(errorText(e));
      setState('idle');
    }
  }
  return (
    <Page
      title="Katalog"
      about="Hamma tafsilot shu yerda: bitta PDF, rasm va raqamlari shu uyning 2D va 3D chizmalaridan."
      action={
        <>
          <Problem text={problem} />
          {state === 'sent' ? (
            <Button onClick={() => webApp()?.close()}>Chatga qaytish</Button>
          ) : (
            <Button loading={busy} onClick={send}>
              {state === 'drawing' ? '3D rasmlar chizilmoqda' : state === 'sending' ? 'Yuborilmoqda' : 'Telegramga yuborish'}
            </Button>
          )}
        </>
      }
    >
      <Segments
        label="Qaysi katalog"
        options={PARTS}
        value={part}
        onChange={(next) => {
          if (busy) return;
          setPart(next);
          setState('idle');
        }}
      />
      {state === 'drawing' && <Notice kind="info">Ikki daqiqagacha vaqt oladi. Ilovani yopmang.</Notice>}
      {state === 'sent' && (
        <Notice kind="info" title="Katalog chatga yuborildi">
          {without3d ? 'Bu telefonda ba’zi 3D rasmlar chiqmadi, chizma va jadvallar to‘liq.' : 'Uni usta yoki arxitektorga ko‘rsatsangiz bo‘ladi.'}
        </Notice>
      )}
      <Group title="Ichida nima bor">
        {INSIDE[part].map(([name, about]) => (
          <div key={name} className="row">
            <span className="row-text">
              <span>{name}</span>
              <span className="muted">{about}</span>
            </span>
          </div>
        ))}
      </Group>
      <Notice>Bu eskiz loyiha. Poydevor, armatura va tomni tuproq tekshirilgach muhandis hisoblab tasdiqlashi shart.</Notice>
    </Page>
  );
}
