import { useState, type ReactNode } from 'react';
import type { CatalogOrder, HouseCatalogInput } from '../../../shared/domain.js';
import { api, errorText } from '../../api/client.js';
import { Button } from '../../components/Button.js';
import { Group, Notice, Page, Problem, Segments } from '../../components/ui.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useSession } from '../../lib/session.js';
import { openChat } from '../../lib/web.js';
import { Steps, useHouse } from './data.js';

export type Part = 'uy' | 'interyer' | 'eksteryer' | 'hovli';
export const PARTS = [
  ['uy', 'Butun uy'],
  ['interyer', 'Interyer'],
  ['eksteryer', 'Tashqi'],
  ['hovli', 'Hovli'],
] as const satisfies readonly (readonly [Part, string])[];
const CLOSE = ['Deraza, eshik, zina, pol yaqindan', 'Har biri alohida: rasm, chizma, aniq o‘lcham'] as const;
const INSIDE: Record<Part, readonly (readonly [string, string])[]> = {
  uy: [
    ['Muqova', 'Uyning to‘liq rasmi va asosiy raqamlar'],
    ['Hovli va ko‘cha', 'Darvoza, bog‘, quyosh yo‘li, masofalar, quvurlar'],
    ['Har qavat', 'Mebelli reja va tepadan 3D'],
    ['Xonalar nega shunday joylashgan', 'Yorug‘lik, tinchlik, qisqa quvur'],
    ['Har bir xona', 'Rasm, reja, to‘rtta devor, material'],
    ['Isitish, suv, havo, elektr', 'Radiator, quvur va rozetkalar joyi'],
    ['Fasad va kesim', 'Aniq o‘lchamlar bilan'],
    CLOSE,
    ['Qurilish bosqichlari', 'Yerdan tomgacha, har biri rasm bilan'],
    ['Materiallar', 'Hamma miqdor va me’yor tekshiruvi'],
  ],
  interyer: [
    ['Har qavat', 'Mebelli reja va tepadan 3D'],
    ['Har bir xona', 'Rasm, reja, to‘rtta devor'],
    CLOSE,
    ['Pardoz materiali', 'Har xonaga va jami'],
  ],
  eksteryer: [
    ['Uy tashqaridan', 'Ko‘cha, hovli va orqa tomondan rasm'],
    ['Hovli', 'Reja, quyosh yo‘li, quvurlar, material'],
    ['Fasadlar', 'O‘lcham, rang va material'],
    CLOSE,
  ],
  hovli: [
    ['Hovli rasmlari', 'Ko‘chadan, tepadan, orqadan'],
    ['Hovli rejasi', 'Hamma narsa o‘lchami va masofasi bilan'],
    ['Quyosh va quvurlar', 'Soya, suv, kanalizatsiya, elektr yo‘li'],
    ['Har bir bino alohida', 'Rasm, chizma va material ro‘yxati'],
    ['Me’yor bilan solishtirish', 'Uy, qo‘shni va daraxtgacha masofa'],
  ],
};
export const isOpen = (order: CatalogOrder | null): order is CatalogOrder => order?.status === 'navbatda' || order?.status === 'chizilmoqda';

export function OrderState({ order }: { order: CatalogOrder }) {
  if (order.status === 'xato')
    return <Notice title="Katalogni yubora olmadik">Botni ochib /start bosing, keyin qayta buyurtma bering.</Notice>;
  if (order.status === 'yuborildi') return <Notice kind="info" title="Oxirgi katalog chatga yuborilgan">Uni usta yoki arxitektorga ko‘rsatsangiz bo‘ladi.</Notice>;
  return (
    <Notice kind="info" title={order.status === 'navbatda' ? 'Buyurtmangiz navbatda' : 'Rasmlar chizilyapti'}>
      {order.drawn} / {order.pictures} rasm tayyor. Bir kun ichida PDF chatga keladi, ilovani yopsangiz ham bo‘ladi.
      <progress className="wide" max={order.pictures} value={order.drawn} aria-label="Tayyor rasmlar" />
    </Notice>
  );
}

/** Ordering and the state of the last order, for the screen and for the card in the chat. */
export function useOrder(wanted: HouseCatalogInput) {
  const last = useAsync(api.lastOrder, 'last-order');
  const [busy, setBusy] = useState<'order' | 'drawings' | 'cancel' | null>(null);
  const [sent, setSent] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const waits = isOpen(last.data);

  async function act(what: NonNullable<typeof busy>, work: () => Promise<unknown>) {
    if (busy) return;
    setProblem(null);
    setBusy(what);
    try {
      await work();
      setSent(what === 'drawings');
    } catch (e) {
      setProblem(errorText(e));
    } finally {
      setBusy(null);
      last.reload();
    }
  }
  return {
    last,
    waits,
    busy,
    sent,
    problem: problem ?? last.error,
    order: () => act('order', () => api.orderCatalog(wanted)),
    drawings: () => act('drawings', () => api.sendDrawings(wanted)),
    cancel: () => act('cancel', () => api.cancelOrder((last.data as CatalogOrder).id)),
  };
}

/** One way to order for every screen: the button, the state of the last order, and the drawings at once. */
export function OrderPage({ title, about, wanted, top, children, after }: { title: string; top?: ReactNode; about?: string; wanted: HouseCatalogInput; children: ReactNode; after?: ReactNode }) {
  const { config } = useSession();
  const { last, waits, busy, sent, problem, order, drawings, cancel } = useOrder(wanted);
  return (
    <Page
      title={title}
      {...(about && { about })}
      action={
        <>
          <Problem text={problem} />
          {waits ? (
            <Button onClick={() => openChat(config.botUsername)}>Botni ochish</Button>
          ) : (
            <Button loading={busy === 'order'} disabled={busy !== null} onClick={order}>
              Buyurtma berish
            </Button>
          )}
        </>
      }
    >
      {top}
      {last.data && <OrderState order={last.data} />}
      {waits && (
        <Button mode="text" loading={busy === 'cancel'} disabled={busy !== null} onClick={cancel}>
          Buyurtmani bekor qilish
        </Button>
      )}
      {children}
      {sent ? (
        <Notice kind="info" title="Chizmalar chatga yuborildi">Rasmli to‘liq katalog uchun buyurtma bering.</Notice>
      ) : (
        <Button mode="soft" loading={busy === 'drawings'} disabled={busy !== null} onClick={drawings}>
          Hozir faqat chizmalarni olish
        </Button>
      )}
      {after}
    </Page>
  );
}

export function HouseCatalogPage() {
  const { house, draft } = useHouse();
  const [part, setPart] = useState<Part>(draft.goal === 'tashqi' ? 'eksteryer' : draft.goal === 'hovli' ? 'hovli' : 'uy');
  return (
    <OrderPage
      title="Katalog"
      about="Rasmli to‘liq loyiha bitta PDF bo‘lib Telegramga keladi."
      top={<Steps now="catalog" />}
      wanted={{ house: house.input, part }}
      after={<Notice>Bu eskiz loyiha. Poydevor, armatura va tomni tuproq tekshirilgach muhandis hisoblab tasdiqlashi shart.</Notice>}
    >
      <Segments label="Qaysi katalog" options={PARTS} value={part} onChange={setPart} />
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
    </OrderPage>
  );
}
