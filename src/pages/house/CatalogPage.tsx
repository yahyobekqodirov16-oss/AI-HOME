import { useState } from 'react';
import { api, errorText } from '../../api/client.js';
import { Button } from '../../components/Button.js';
import { Group, Notice, Page, Problem } from '../../components/ui.js';
import { insidePictures } from '../../lib/house-pictures.js';
import { webApp } from '../../lib/telegram.js';
import { useHouse } from './data.js';

export function HouseCatalogPage() {
  const { house } = useHouse();
  const [state, setState] = useState<'idle' | 'drawing' | 'sending' | 'sent'>('idle');
  const [without3d, setWithout3d] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const parts = [
    ['Umumiy ko‘rinish', 'Uyning 3D rasmi va asosiy raqamlari'],
    ['Yer va uy joylashuvi', 'Chegaragacha masofalar'],
    [house.floors.length > 1 ? 'Har qavat rejasi' : 'Uy rejasi', 'Xona, devor, eshik va deraza o‘lchamlari'],
    ['Ichi 3D da', 'Mebeli va xona o‘lchamlari bilan'],
    ['Old, orqa, yon fasad va kesim', 'Balandlik belgilari bilan'],
    ['Jadvallar', 'Xonalar, eshik va derazalar, material miqdori'],
  ] as const;

  async function send() {
    if (state === 'drawing' || state === 'sending') return;
    setProblem(null);
    setState('drawing');
    // The drawings are complete without the 3D pictures, for phones that cannot make them.
    const [outside, inside] = await Promise.all([
      import('../../three/house-outside.js').then((m) => m.outsidePicture(house)).catch(() => undefined),
      insidePictures(house).catch(() => []),
    ]);
    setWithout3d(!outside || inside.length === 0);
    setState('sending');
    try {
      await api.sendHousePdf({ house: house.input, ...(outside && { outside }), inside });
      setState('sent');
    } catch (e) {
      setProblem(errorText(e));
      setState('idle');
    }
  }
  return (
    <Page
      title="Uy katalogi"
      about="Bitta PDF. Rasmlari shu uyning 2D va 3D chizmalaridan olinadi, raqamlari hamma sahifada bir xil."
      action={
        <>
          <Problem text={problem} />
          {state === 'sent' ? (
            <Button onClick={() => webApp()?.close()}>Chatga qaytish</Button>
          ) : (
            <Button loading={state !== 'idle'} onClick={send}>
              {state === 'drawing' ? '3D rasmlar tayyorlanmoqda' : state === 'sending' ? 'Yuborilmoqda' : 'Telegramga yuborish'}
            </Button>
          )}
        </>
      }
    >
      {state === 'sent' && (
        <Notice kind="info" title="Katalog chatga yuborildi">
          {without3d
            ? 'Bu telefonda 3D rasm chiqmadi, chizma va jadvallar to‘liq.'
            : 'Uni usta yoki arxitektorga ko‘rsatsangiz bo‘ladi.'}
        </Notice>
      )}
      <Group title="Ichida nima bor">
        {parts.map(([name, about]) => (
          <div key={name} className="row">
            <span className="row-text">
              <span>{name}</span>
              <span className="muted">{about}</span>
            </span>
          </div>
        ))}
      </Group>
      <Notice>Bu eskiz loyiha. Qurilishdan oldin arxitektor va muhandis tasdiqlashi shart.</Notice>
    </Page>
  );
}
