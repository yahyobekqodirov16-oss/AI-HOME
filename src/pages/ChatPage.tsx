import { Camera, ChevronRight, MessageCircle, SendHorizontal, Sparkles, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CHAT_TEXT, questionsFor, wishedHouse, type ChatAction } from '../../shared/chat.js';
import { sizeText as sizes } from '../../shared/drawing.js';
import { bedroomCount } from '../../shared/house-maker.js';
import { Button } from '../components/Button.js';
import { Empty, Group, NavRow, Page, Problem } from '../components/ui.js';
import { ask, askAgain, clearChat, useChat, type ChatEntry } from '../lib/chat.js';
import { useCity } from '../lib/city.js';
import { EMPTY_HOUSE, houseOf, readHouse, saveHouse, savedHouse, type HouseDraft } from '../lib/house.js';
import { smallPhoto } from '../lib/photo.js';
import { useSession } from '../lib/session.js';
import { emptyDraft, saveDraft, savedDraft, sizeText } from '../lib/sizes.js';
import { keep, kept } from '../lib/web.js';

const AGREED = 'ai-home:chat-rozi';

export function ChatPage() {
  const { config } = useSession();
  const [agreed, setAgreed] = useState(() => kept('localStorage', AGREED) === '1');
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
            <li>AI uyingiz va kataloglaringizni biladi: “hammomim qancha turadi?” deb so‘rasangiz bo‘ladi.</li>
            <li>Uyni o‘zgartirishni ham so‘rang. Tugmani bosmaguningizcha hech narsa o‘zgarmaydi.</li>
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
  const place = search.get('dan') ?? '';
  const [city] = useCity();
  const { entries, busy, error, left } = useChat();
  const [text, setText] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [wrong, setWrong] = useState<string | null>(null);
  const [sure, setSure] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);

  // The newest is at the bottom. After the jump to the top that every new screen starts with.
  useEffect(() => {
    if (entries.length === 0) return;
    const timer = setTimeout(() => window.scrollTo(0, document.documentElement.scrollHeight), 30);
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
            <p className="bubble ai">Assalomu alaykum! Uyingiz, ta’mir, material va narxlar haqida so‘rang.</p>
            <div className="chips">
              {questionsFor(place).map((q) => (
                <button key={q} type="button" className="chip" disabled={busy} onClick={() => ask(q, null, city, place)}>
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}
        {entries.map((entry) => (
          <Entry key={`${entry.id}-${entry.from}`} entry={entry} />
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
  );
}

function Entry({ entry }: { entry: ChatEntry }) {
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
      {entry.actions?.map((action, i) => (
        <Act key={i} action={action} />
      ))}
    </div>
  );
}

const typed = (value: number) => String(value).replace('.', ',');
/** One tap takes over what the AI offered. A changed house can be put back. */
function Act({ action }: { action: ChatAction }) {
  const navigate = useNavigate();
  const { config } = useSession();
  const [before, setBefore] = useState<HouseDraft | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const shown = useRef<HTMLDivElement>(null);
  // In braces: newer browsers return something from it, which must not become the effect's clean-up.
  useEffect(() => {
    shown.current?.scrollIntoView({ block: 'nearest' });
  }, [before]);

  function takeHouse({ wish, goal }: Extract<ChatAction, { kind: 'uy' }>) {
    const draft = savedHouse();
    const now = draft.done ? readHouse(draft) : null;
    const next = wishedHouse(now?.success ? now.data : null, wish);
    // The house may have been changed since the answer.
    if (!next) return setSaid('Uyingiz keyin o‘zgargan, bu endi sig‘maydi. Qayta so‘rab ko‘ring.');
    const { plotLength, plotWidth, street, ...input } = next.input;
    const base = draft.done ? draft : { ...EMPTY_HOUSE, goal: goal ?? ('uy' as const) };
    const changed: HouseDraft = {
      name: base.name,
      goal: base.goal,
      at: base.at,
      done: true,
      ...input,
      street: street ?? null,
      plotLength: typed(plotLength),
      plotWidth: typed(plotWidth),
    };
    const house = houseOf(changed);
    if (!house) return setSaid('Bu o‘zgarish uyga sig‘madi.');
    saveHouse(changed);
    setBefore(draft);
    setSaid(`Tayyor: ${sizes(house.outerW, house.outerD)}, ${house.input.storeys} qavat, ${bedroomCount(house.input)} yotoqxona.`);
  }

  const part = action.kind === 'uy' ? action.goal : undefined;
  if (before)
    return (
      <div className="card stack chat-done" ref={shown}>
        <p>{said}</p>
        <div className="chips">
          <button type="button" className="chip" aria-pressed="true" onClick={() => navigate(part === 'hovli' ? '/house/plot' : part === 'tashqi' ? '/house/front' : '/house')}>
            {part === 'hovli' ? 'Hovlini ko‘rish' : 'Uyni ko‘rish'}
          </button>
          <button
            type="button"
            className="chip"
            onClick={() => {
              saveHouse(before);
              setBefore(null);
              setSaid('Avvalgi holiga qaytdi.');
            }}
          >
            Qaytarish
          </button>
        </div>
      </div>
    );
  return (
    <>
      <button
        type="button"
        className={action.kind === 'och' ? 'chat-act' : 'chat-act main'}
        onClick={() => {
          if (action.kind === 'och') return navigate(action.to);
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
          navigate(`/new?step=${wet ? 3 : 2}`);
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
