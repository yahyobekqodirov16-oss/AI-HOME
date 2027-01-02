import { Camera, ChevronRight, MessageCircle, SendHorizontal, Sparkles, X } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { CHAT_TEXT, cardOf, questionsFor, wishedHouse, type ChatAction } from '../../shared/chat.js';
import { sizeText as sizes } from '../../shared/drawing.js';
import { bedroomCount } from '../../shared/house-maker.js';
import { Button } from '../components/Button.js';
import { Empty, Group, NavRow, Page, Problem } from '../components/ui.js';
import { ask, askAgain, clearChat, show, useChat, type ChatEntry } from '../lib/chat.js';
import { useCity } from '../lib/city.js';
import { changeHouse, draftWith, readHouse, sameHouse, savedHouse, useHouseDraft, type HouseDraft } from '../lib/house.js';
import { blueLook } from '../lib/look.js';
import { panelAddress } from '../lib/panel.js';
import { smallPhoto } from '../lib/photo.js';
import { useSession } from '../lib/session.js';
import { emptyDraft, saveDraft, savedDraft, sizeText } from '../lib/sizes.js';
import { keep, kept } from '../lib/web.js';
import { Card, type Open } from './chat/Cards.js';
import { Panel } from './chat/Panel.js';

/** Work that can be started without writing. */
const QUICK = [
  ['Reja', '/house/plan', 'Uyingiz rejasi.'],
  ['Ichi 3D', '/house/design', 'Uyning ichi. Yonga surib aylantiring.'],
  ['Tashqi', '/house/front', 'Uyning tashqarisi. Uslubini tanlang.'],
  ['Hovli', '/house/plot', 'Hovlingiz. Kerakli narsalarni belgilang.'],
  ['Material', '/house/materials', 'Uyingizga ketadigan material.'],
  ['Katalog', '/house/catalog', 'PDF katalog buyurtmasi.'],
] as const;
/** Sections with lists of their own open over the talk. */
const OVER = [
  ['Narxlar', '/materials'],
  ['Xona bezash', '/start/interior'],
  ['Hammom', '/catalogs'],
  ['Bitta bino', '/start/building'],
  ['Kalkulyator', '/tools/calc'],
] as const;

const AGREED = 'ai-home:chat-rozi';

export function ChatPage() {
  const { config } = useSession();
  const [agreed, setAgreed] = useState(() => kept('localStorage', AGREED) === '1');
  useLayoutEffect(() => {
    blueLook(true);
    return () => blueLook(false);
  }, []);
  if (!config.aiEnabled) {
    return (
      <Page title="AI chat" tabs>
        <Empty icon={<MessageCircle size={28} aria-hidden="true" />} title="AI hozir ulanmagan">
          Savolingizni odamga bering yoki kerakli bo‘limni o‘zingiz oching.
        </Empty>
        <Group>
          <NavRow to="/tools/help" title="Yordam so‘rash" about="Telefon qoldiring, o‘zimiz qo‘ng‘iroq qilamiz" />
          <NavRow to="/materials" title="Narxlar" about="Material, narx va do‘konlar" />
          <NavRow to="/tools/guides" title="Maslahatlar" about="O‘lchash, usta, xarid" />
        </Group>
      </Page>
    );
  }
  if (!agreed) {
    return (
      <Page
        title="AI chat"
        about="Uy, ta’mir, material va narx haqida so‘rang"
        tabs
        action={
          <Button
            onClick={() => {
              keep('localStorage', AGREED, '1');
              setAgreed(true);
            }}
          >
            Roziman, boshlash
          </Button>
        }
      >
        <div className="card">
          <ul className="steps">
            <li>Narx va miqdorni ilova hisoblaydi, AI ularni o‘zidan to‘qimaydi.</li>
            <li>Reja, 3D, tashqi ko‘rinish, hovli, narx va katalog shu chatning o‘zida ochiladi.</li>
            <li>Yozib so‘rang yoki kartada bosib o‘zgartiring. Siz bosmaguningizcha hech narsa o‘zgarmaydi.</li>
          </ul>
        </div>
        <p className="muted inset">
          Yozganingiz, rasmingiz, uy va katalog o‘lchamlaringiz Google Gemini xizmatiga yuboriladi. Google bepul tarifdagi ma’lumotdan o‘z mahsulotlarini yaxshilashda foydalanadi. Ismingiz va telefoningiz yuborilmaydi, ularni chatga yozmang. Suhbat faqat shu qurilmada saqlanadi.
        </p>
      </Page>
    );
  }
  return <Talk />;
}

function Talk() {
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const { search: query, state } = useLocation();
  const over = panelAddress(query);
  // What was open last is what "this" means in the next question.
  const [seen, setSeen] = useState<string | null>(null);
  const place = seen ?? search.get('dan') ?? '';
  const house = useHouseDraft();
  const before = useRef<HouseDraft | null>(null);
  const open = useCallback<Open>(
    (to) => {
      before.current = savedHouse();
      navigate(`/chat?och=${encodeURIComponent(to)}`, { state: { fromChat: true }, replace: panelAddress(window.location.hash.split('?')[1] ?? '') !== null });
    },
    [navigate],
  );
  const pushed = (state as { fromChat?: boolean } | null)?.fromChat === true;
  const close = useCallback(
    (last: string) => {
      setSeen(last);
      if (pushed) navigate(-1);
      else navigate('/chat', { replace: true });
    },
    [navigate, pushed],
  );
  const [city] = useCity();
  const { entries, busy, error, left } = useChat();
  const [text, setText] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [wrong, setWrong] = useState<string | null>(null);
  const [sure, setSure] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const liveId = [...entries].reverse().find((e) => e.actions?.some((a) => isWork(a, house.done)))?.id;
  // A house made or changed over the talk comes into the talk, also when the phone's own back button closed it.
  const wasOver = useRef(over);
  useEffect(() => {
    if (wasOver.current && !over && before.current && house.done && !sameHouse(before.current, house) && liveId !== entries.at(-1)?.id)
      show(null, before.current.done ? 'O‘zgarish saqlandi.' : 'Uyingiz tayyor.', [{ kind: 'och', name: 'Uyim', to: house.goal === 'hovli' ? '/house/plot' : house.goal === 'tashqi' ? '/house/front' : '/house/plan' }]);
    wasOver.current = over;
  }, [over]);

  // The newest is at the bottom, and a long card is shown from its top. After the jump to the top that every new screen starts with.
  const newest = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (entries.length === 0) return;
    const timer = setTimeout(() => {
      if (!busy && !error && newest.current && newest.current.offsetHeight > window.innerHeight * 0.55) newest.current.scrollIntoView({ block: 'start' });
      else window.scrollTo(0, document.documentElement.scrollHeight);
    }, 60);
    return () => clearTimeout(timer);
  }, [entries.length, busy, error]);
  // The field grows with what is typed.
  useEffect(() => {
    const field = box.current;
    if (!field) return;
    field.style.height = 'auto';
    field.style.height = `${Math.min(field.scrollHeight + 2, 140)}px`;
  }, [text]);

  function send(event?: FormEvent) {
    event?.preventDefault();
    const question = text.trim() || (photo ? 'Rasmga qarab maslahat bering' : '');
    if (!question || busy) return;
    ask(question, photo, city, place);
    setText('');
    setPhoto(null);
    setWrong(null);
  }
  async function pick(file: File | undefined) {
    if (!file) return;
    try {
      setPhoto(await smallPhoto(file));
      setWrong(null);
    } catch (e) {
      setWrong(e instanceof Error ? e.message : 'Rasm ochilmadi');
    }
  }

  return (
    <>
    <Page
      title="AI chat"
      tabs
      action={
        <form className="composer" onSubmit={send}>
          <Problem text={wrong} />
          {photo && (
            <span className="composer-photo">
              <img src={photo} alt="Yuboriladigan rasm" />
              <button type="button" className="round-button" aria-label="Rasmni olib tashlash" onClick={() => setPhoto(null)}>
                <X size={18} aria-hidden="true" />
              </button>
            </span>
          )}
          <div className="chips line quick" role="group" aria-label="Tez ochish">
            {QUICK.map(([name, to, text]) => (
              <button key={to} type="button" className="chip" disabled={busy} onClick={() => show(name, house.done ? text : 'Avval yer o‘lchamini tanlang, uyni shu yerda tuzamiz.', [{ kind: 'och', name, to }])}>
                {name}
              </button>
            ))}
            {OVER.map(([name, to]) => (
              <button key={to} type="button" className="chip" onClick={() => open(to)}>
                {name}
              </button>
            ))}
          </div>
          <div className="composer-row">
            <label className="round-button pick-file" title="Rasm qo‘shish">
              <Camera size={20} aria-hidden="true" />
              <input type="file" accept="image/*" aria-label="Rasm qo‘shish" onChange={(e) => {
                void pick(e.target.files?.[0]);
                // The same picture can be chosen again.
                e.target.value = '';
              }} />
            </label>
            <textarea
              ref={box}
              rows={1}
              value={text}
              maxLength={CHAT_TEXT}
              placeholder="Savolingizni yozing"
              aria-label="Savolingiz"
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                // On a computer Enter sends; on a phone it starts a new line.
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia('(pointer: fine)').matches) {
                  e.preventDefault();
                  send();
                }
              }}
            />
            <button type="submit" className="round-button send" aria-label="Yuborish" disabled={busy || (!text.trim() && !photo)}>
              <SendHorizontal size={20} aria-hidden="true" />
            </button>
          </div>
        </form>
      }
    >
      <div className="chat-log" role="log" aria-live="polite">
        {entries.length === 0 && (
          <div className="stack">
            <div className="chat-hero">
              <img src={`${import.meta.env.BASE_URL}sayt/uy-kichik.webp`} alt="" />
              <div>
                <h2>Uyingizni shu yerda tuzamiz</h2>
                <p>Reja, 3D, tashqi ko‘rinish, hovli va katalog. Hammasi chatning ichida.</p>
                <button
                  type="button"
                  className="button main"
                  disabled={busy}
                  onClick={() => show(house.done ? 'Uyimni ko‘rsat' : 'Uy tuzmoqchiman', house.done ? 'Uyingiz shu. Kartada bosib yoki yozib o‘zgartiring.' : 'Yer o‘lchamini tanlang, qolganini birga qilamiz.', [{ kind: 'och', name: 'Uyim', to: '/house/plan' }])}
                >
                  {house.done ? 'Uyimni davom ettirish' : 'Uy tuzishni boshlash'} <ChevronRight size={20} aria-hidden="true" />
                </button>
              </div>
            </div>
            <p className="bubble ai">Assalomu alaykum! Nima kerakligini yozing yoki pastdan tanlang.</p>
            <div className="chips">
              {questionsFor(place).map((q) => (
                <button key={q} type="button" className="chip" disabled={busy} onClick={() => ask(q, null, city, place)}>
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}
        {entries.map((entry, i) => (
          <div key={`${entry.id}-${entry.from}`} className="chat-turn" ref={i === entries.length - 1 ? newest : undefined}>
            <Entry entry={entry} live={entry.id === liveId} open={open} />
          </div>
        ))}
        {busy && (
          <p className="bubble ai muted" role="status">
            Javob tayyorlanmoqda…
          </p>
        )}
        {error && (
          <div className="stack">
            <Problem text={error} />
            <div className="chips">
              <button type="button" className="chip" onClick={() => askAgain(city, place)}>
                Qayta yuborish
              </button>
            </div>
          </div>
        )}
      </div>
      {entries.length > 0 && !busy && (
        <div className="chat-foot muted">
          <span>AI xato qilishi mumkin.{left !== null && left <= 5 ? ` Bugun yana ${left} ta savol.` : ''}</span>
          <button
            type="button"
            className="link"
            onBlur={() => setSure(false)}
            onClick={() => {
              if (sure) clearChat();
              setSure(!sure);
            }}
          >
            {sure ? 'Ha, o‘chirilsin' : 'Suhbatni o‘chirish'}
          </button>
        </div>
      )}
    </Page>
    {over && <Panel to={over} onClose={close} />}
    </>
  );
}

/** Work on the house is shown once, where the talk is now; what was above becomes a button. */
const isWork = (action: ChatAction, hasHouse: boolean) => action.kind === 'och' && ['uy', 'boshlash'].includes(cardOf(action.to, hasHouse)?.card ?? '');

function Entry({ entry, live, open }: { entry: ChatEntry; live: boolean; open: Open }) {
  const hasHouse = useHouseDraft().done;
  const work = live ? entry.actions?.find((a) => isWork(a, hasHouse)) : undefined;
  return (
    <div className={`chat-entry ${entry.from}`}>
      <p className={`bubble ${entry.from}`}>
        {entry.photo && (
          <span className="photo-mark">
            <Camera size={16} aria-hidden="true" /> Rasm
          </span>
        )}
        {entry.text}
      </p>
      {entry.actions?.map((action, i) => {
        const card = action.kind === 'och' ? cardOf(action.to, hasHouse) : null;
        return card && (action === work || !isWork(action, hasHouse)) ? <Card key={i} card={card} open={open} /> : <Act key={i} action={action} open={open} />;
      })}
    </div>
  );
}

/** One tap takes over what the AI offered. */
function Act({ action, open }: { action: ChatAction; open: Open }) {
  const { config } = useSession();
  const [said, setSaid] = useState<string | null>(null);

  function takeHouse({ wish, goal }: Extract<ChatAction, { kind: 'uy' }>) {
    const draft = savedHouse();
    const now = draft.done ? readHouse(draft) : null;
    const house = wishedHouse(now?.success ? now.data : null, wish);
    // The house may have been changed since the answer.
    if (!house) return setSaid('Uyingiz keyin o‘zgargan, bu endi sig‘maydi. Qayta so‘rab ko‘ring.');
    changeHouse(draftWith(draft, house, goal));
    const to = goal === 'hovli' ? '/house/plot' : goal === 'tashqi' || (wish.front && Object.keys(wish).length === 1) ? '/house/front' : '/house/plan';
    show(null, `Tayyor: ${sizes(house.outerW, house.outerD)}, ${house.input.storeys} qavat, ${bedroomCount(house.input)} yotoqxona. Yoqmasa, kartadagi qaytarish tugmasini bosing.`, [{ kind: 'och', name: 'Uyim', to }]);
  }

  return (
    <>
      <button
        type="button"
        className={action.kind === 'och' ? 'chat-act' : 'chat-act main'}
        onClick={() => {
          if (action.kind === 'och') return open(action.to);
          if (action.kind === 'uy') return takeHouse(action);
          const { length, width, height, wet, style } = action.bath;
          const { layout: _layout, doorAt: _doorAt, colors: _colors, ...draft } = savedDraft(
            emptyDraft(config.cities),
            config.cities.map((c) => c.name),
          );
          saveDraft({
            ...draft,
            length: sizeText(length),
            width: sizeText(width),
            ...(height && { height: sizeText(height) }),
            ...(wet && { wet }),
            ...(style && { style }),
          });
          open(`/new?step=${wet ? 3 : 2}`);
        }}
      >
        {action.kind !== 'och' && <Sparkles size={18} aria-hidden="true" />}
        <span>{action.name}</span>
        {action.kind === 'och' && <ChevronRight size={18} aria-hidden="true" />}
      </button>
      {said && <p className="muted inset">{said}</p>}
    </>
  );
}
