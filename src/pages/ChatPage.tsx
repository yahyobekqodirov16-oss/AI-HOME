import { ArrowLeft, ArrowUp, Camera, Check, ChevronRight, FolderCheck, Menu as MenuIcon, Sparkles, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { CHAT_TEXT, cardOf, questionsFor, type ChatAction } from '../../shared/chat.js';
import { errorText } from '../api/client.js';
import { Spinner } from '../components/Button.js';
import { FullscreenButton } from '../components/FullscreenButton.js';
import { Logo } from '../components/Logo.js';
import { Problem, Tabs } from '../components/ui.js';
import { ask, askAgain, doWork, show, useChat, type ChatEntry } from '../lib/chat.js';
import { useCity } from '../lib/city.js';
import { sameHouse, savedHouse, useHouseDraft, type HouseDraft } from '../lib/house.js';
import { panelAddress } from '../lib/panel.js';
import { smallPhoto } from '../lib/photo.js';
import { keep, kept } from '../lib/web.js';
import { HOUSE_STEPS } from '../lib/steps.js';
import { isBeside, useWideTalk } from '../lib/wide.js';
import { Card, houseAddress, type Go, type Open } from './chat/Cards.js';
import { Menu } from './chat/Menu.js';
import { Panel } from './chat/Panel.js';

/** Work that can be started without writing: a card in the talk, without the AI. */
const QUICK = [
  ['Narxlar', '/materials'],
  ['Xona bezash', '/start/interior'],
  ['Hammom', '/catalogs'],
  ['Material', '/house/materials'],
  ['Bitta bino', '/start/building'],
  ['Kalkulyator', '/tools/calc'],
] as const;

const AGREED = 'ai-home:chat-rozi';
const HERE = 'Marhamat:';

/** The AI chat: the talk, and the work of every other section in it, for those who would rather write than press. */
export function ChatPage({ onBack }: { onBack: (() => void) | null }) {
  const navigate = useNavigate();
  const { search: query, state, key: turn } = useLocation();
  const over = panelAddress(query);
  // What was open last is what "this" means in the next question.
  const [seen, setSeen] = useState(() => new URLSearchParams(query).get('dan'));
  const place = seen ?? '';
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
  const go = useCallback<Go>(
    (name, to) => {
      const card = cardOf(to, savedHouse().done);
      const address = card && houseAddress(card);
      if (!card || (address && isBeside())) return open(address ?? to);
      // The talk is what one looks at now.
      if (panelAddress(window.location.hash.split('?')[1] ?? '')) navigate('/chat', { replace: true });
      show(name, HERE, [{ kind: 'och', name, to }]);
    },
    [open, navigate],
  );
  const [city] = useCity();
  const { id, entries, busy, error, left, mode } = useChat();
  const [text, setText] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [wrong, setWrong] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [agreed, setAgreed] = useState(() => kept('localStorage', AGREED) === '1');
  /** A question that waits for the customer's consent. */
  const [waits, setWaits] = useState<string | null>(null);
  const wide = useWideTalk();
  const box = useRef<HTMLTextAreaElement>(null);
  const liveId = [...entries].reverse().find((e) => e.actions?.some((a) => isWork(a, house.done)))?.id;
  // A house made or changed over the talk comes into the talk, also when the phone's own back button closed it.
  const wasOver = useRef(over);
  useEffect(() => {
    if (wasOver.current && !over && before.current && house.done && !sameHouse(before.current, house) && liveId !== entries.at(-1)?.id)
      show(null, before.current.done ? 'O‘zgarish saqlandi.' : 'Uyingiz tayyor.', [{ kind: 'och', name: 'Uyim', to: HOUSE_STEPS.find((s) => s.id === house.at)?.to ?? '/house/plan' }]);
    if (over) before.current ??= savedHouse();
    wasOver.current = over;
  }, [over]);

  // The house that was just made or changed is shown at once beside the talk.
  const news = useRef({ talk: id, last: entries.at(-1)?.id, busy });
  useEffect(() => {
    const was = news.current;
    const last = entries.at(-1);
    news.current = { talk: id, last: last?.id, busy };
    if (busy || was.talk !== id || !last || last.from !== 'ai' || (last.id === was.last && !was.busy) || !(was.busy || last.steps) || !isBeside()) return;
    const card = last.actions?.flatMap((a) => (a.kind === 'och' && isWork(a, savedHouse().done) ? (cardOf(a.to, savedHouse().done) ?? []) : []))[0];
    const address = card && houseAddress(card);
    if (address) open(address);
  }, [id, entries, busy]);

  // The newest is at the bottom, and a long card is shown from its top. After the jump to the top that every new screen starts with.
  const newest = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (entries.length === 0 && !waits) return;
    const timer = setTimeout(() => {
      if (!busy && !error && newest.current && newest.current.offsetHeight > window.innerHeight * 0.55) newest.current.scrollIntoView({ block: 'start' });
      else window.scrollTo(0, document.documentElement.scrollHeight);
    }, 60);
    return () => clearTimeout(timer);
  }, [id, entries.length, busy, error, waits]);
  // The field grows with what is typed.
  useEffect(() => {
    const field = box.current;
    if (!field) return;
    field.style.height = 'auto';
    field.style.height = `${Math.min(field.scrollHeight + 2, 140)}px`;
  }, [text]);

  /** Nothing goes to Google before the customer has agreed to it. */
  function put(question: string) {
    if (!agreed) return setWaits(question);
    ask(question, photo, city, place);
    setPhoto(null);
  }
  function agree() {
    keep('localStorage', AGREED, '1');
    setAgreed(true);
    if (waits) ask(waits, photo, city, place);
    setWaits(null);
    setPhoto(null);
  }
  function send(event?: FormEvent) {
    event?.preventDefault();
    const question = text.trim() || (photo ? 'Rasmga qarab maslahat bering' : '');
    if (!question || busy) return;
    put(question);
    setText('');
    setWrong(null);
    // The keyboard of a phone would lie over the answer.
    if (window.matchMedia('(pointer: coarse)').matches) box.current?.blur();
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

  /** Steps are gone through in place: only the first one puts the house into the talk. */
  function step({ to, name }: { to: string; name: string }) {
    const address = house.done ? to : '/house/new';
    if (isBeside()) open(address);
    else show(name, HERE, [{ kind: 'och', name, to: address }]);
  }
  const empty = entries.length === 0 && !waits;
  return (
    <div className="chat-page">
      {(menu || (wide && !over)) && <Menu stays={wide && !over} onClose={() => setMenu(false)} open={open} go={go} />}
      <header className="chat-top">
        {onBack && (
          <button type="button" className="round-button" aria-label="Orqaga" onClick={onBack}>
            <ArrowLeft size={22} aria-hidden="true" />
          </button>
        )}
        {(!wide || over) && (
          <button type="button" className="round-button" aria-label="Menyu va suhbatlar" onClick={() => setMenu(true)}>
            <MenuIcon size={22} aria-hidden="true" />
          </button>
        )}
        <Logo />
        <button type="button" className="done-button" disabled={busy} onClick={() => go('Tayyor ishlar', '/ishlar')}>
          <FolderCheck size={20} aria-hidden="true" /> Tayyor ishlar
        </button>
        <FullscreenButton />
      </header>
      <div className="page">
        <main className="content">
          <div className="chat-log" role="log" aria-live="polite">
            {empty && (
              <div className="stack">
                <div className="chat-hero">
                  <img src={`${import.meta.env.BASE_URL}sayt/uy-kichik.webp`} alt="" />
                  <div>
                    <h1>Nima quramiz?</h1>
                    <p>Yozing, men tuzaman: reja, 3D, tashqi ko‘rinish, hovli, narx va PDF. Yozishni istamasangiz, hamma bo‘lim o‘zi ham ochiladi.</p>
                    <button type="button" className="button main" disabled={busy} onClick={() => go(house.done ? 'Uyimni ko‘rsat' : 'Uy tuzmoqchiman', '/house/plan')}>
                      {house.done ? 'Uyimni davom ettirish' : 'Uy tuzishni boshlash'} <ChevronRight size={20} aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <div className="chips">
                  {questionsFor(place).map((q) => (
                    <button key={q} type="button" className="chip" disabled={busy} onClick={() => put(q)}>
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {entries.map((entry, i) => (
              <div key={`${entry.id}-${entry.from}`} className="chat-turn" ref={i === entries.length - 1 ? newest : undefined}>
                <Entry entry={entry} live={entry.id === liveId} open={open} go={go} />
              </div>
            ))}
            {waits && (
              <>
                <div className="chat-entry men">
                  <p className="bubble men">{waits}</p>
                </div>
                <div className="card stack work agree">
                  <h2>Yuborishdan oldin roziligingiz kerak</h2>
                  <p>Yozganingiz, rasmingiz, uy va katalog o‘lchamlaringiz Google Gemini xizmatiga yuboriladi. Google bepul tarifdagi ma’lumotdan o‘z mahsulotlarini yaxshilashda foydalanadi.</p>
                  <p className="muted">Ismingiz va telefoningiz yuborilmaydi, ularni chatga yozmang. Suhbat faqat shu qurilmada saqlanadi. AI so‘raganingizni darhol bajaradi, har o‘zgarishni qaytarsa bo‘ladi. Buni menyuda o‘zgartirasiz.</p>
                  <button type="button" className="button main" onClick={agree}>
                    Roziman, yuborish
                  </button>
                  <button
                    type="button"
                    className="button text"
                    onClick={() => {
                      setText(waits);
                      setWaits(null);
                    }}
                  >
                    Yo‘q, AI’siz davom etaman
                  </button>
                </div>
              </>
            )}
            {busy && (
              <p className="working" role="status">
                <Spinner /> {mode === 'ozi' ? 'Ishlayapman…' : 'O‘ylayapman…'}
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
            <p className="chat-foot muted">AI xato qilishi mumkin.{left !== null && left <= 5 ? ` Bugun yana ${left} ta savol.` : ''}</p>
          )}
        </main>
        <div className="action">
          {/* A press beside the field leaves the keyboard where it is, so that nothing moves from under the finger. */}
          <form className="composer" onSubmit={send} onMouseDown={(e) => e.target !== box.current && e.preventDefault()}>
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
              {HOUSE_STEPS.map((s, i) => (
                <button key={s.id} type="button" className="chip house-step" disabled={busy || (!house.done && i > 0)} onClick={() => step(s)}>
                  {i + 1}. {s.name}
                </button>
              ))}
              {QUICK.map(([name, to]) => (
                <button key={to} type="button" className="chip" disabled={busy} onClick={() => go(name, to)}>
                  {name}
                </button>
              ))}
            </div>
            <div className="composer-row">
              <label className="round-button pick-file" title="Rasm qo‘shish">
                <Camera size={20} aria-hidden="true" />
                <input
                  type="file"
                  accept="image/*"
                  aria-label="Rasm qo‘shish"
                  onChange={(e) => {
                    void pick(e.target.files?.[0]);
                    // The same picture can be chosen again.
                    e.target.value = '';
                  }}
                />
              </label>
              <textarea
                ref={box}
                rows={1}
                value={text}
                maxLength={CHAT_TEXT}
                placeholder="Nima qilay?"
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
                <ArrowUp size={22} aria-hidden="true" />
              </button>
            </div>
          </form>
          <Tabs />
        </div>
      </div>
      {over && <Panel to={over} turn={turn} onClose={close} onPlace={setSeen} />}
    </div>
  );
}

/** Work on the house is shown once, where the talk is now; what was above becomes a button. */
const isWork = (action: ChatAction, hasHouse: boolean) => action.kind === 'och' && ['uy', 'boshlash', 'buyurtma'].includes(cardOf(action.to, hasHouse)?.card ?? '');

function Entry({ entry, live, open, go }: { entry: ChatEntry; live: boolean; open: Open; go: Go }) {
  const hasHouse = useHouseDraft().done;
  // An empty start would stand in the way of the house that is offered right above it.
  const offered = !hasHouse && entry.actions?.some((a) => a.kind === 'uy');
  const work = live && !offered ? entry.actions?.find((a) => isWork(a, hasHouse)) : undefined;
  return (
    <div className={`chat-entry ${entry.from}`}>
      {entry.steps && (
        <ul className="did" aria-label="Bajarilgan ishlar">
          {entry.steps.map((step, i) => (
            <li key={i}>
              <Check size={16} aria-hidden="true" /> {step}
            </li>
          ))}
        </ul>
      )}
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
        return card && (action === work || !isWork(action, hasHouse)) ? <Card key={i} card={card} open={open} go={go} /> : <Act key={i} action={action} go={go} />;
      })}
    </div>
  );
}

/** One tap takes over what the AI offered. */
function Act({ action, go }: { action: ChatAction; go: Go }) {
  const [city] = useCity();
  const [said, setSaid] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function work() {
    if (action.kind === 'och') return go(action.name, action.to);
    setBusy(true);
    setSaid(null);
    try {
      const { step, see } = await doWork(action, city);
      show(null, action.kind === 'uy' ? 'Tayyor. Yoqmasa, kartadagi qaytarish tugmasini bosing.' : 'Tayyor.', [see], [step]);
    } catch (e) {
      setSaid(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button type="button" className={action.kind === 'och' ? 'chat-act' : 'chat-act main'} disabled={busy} onClick={() => void work()}>
        {busy ? <Spinner /> : action.kind !== 'och' && <Sparkles size={18} aria-hidden="true" />}
        <span>{action.name}</span>
        {action.kind === 'och' && <ChevronRight size={18} aria-hidden="true" />}
      </button>
      <Problem text={said} />
    </>
  );
}
