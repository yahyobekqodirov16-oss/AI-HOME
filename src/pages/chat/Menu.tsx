import { Calculator, FolderCheck, Images, Lightbulb, LifeBuoy, LogIn, LogOut, MessageCircle, MessageCirclePlus, Settings, Tag, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../api/client.js';
import { Segments } from '../../components/ui.js';
import { clearAllTalks, newTalk, openTalk, setMode, titleOf, useChat } from '../../lib/chat.js';
import { setInnerBack } from '../../lib/panel.js';
import { useSession } from '../../lib/session.js';
import { onWeb } from '../../lib/web.js';
import type { Go, Open } from './Cards.js';

/** Talks, what was made, and how the AI works. On a computer it stays beside the talk. */
export function Menu({ stays, onClose, open, go }: { stays: boolean; onClose: () => void; open: Open; go: Go }) {
  const { user, guest } = useSession();
  const navigate = useNavigate();
  const { id, entries, older, mode, busy } = useChat();
  const [sure, setSure] = useState(false);
  const frame = useRef<HTMLElement>(null);
  const latest = useRef(onClose);
  latest.current = onClose;
  useEffect(() => {
    if (stays) return;
    const before = document.activeElement;
    frame.current?.focus({ preventScroll: true });
    const restore = setInnerBack(() => latest.current());
    return () => {
      restore();
      if (before instanceof HTMLElement) before.focus({ preventScroll: true });
    };
  }, [stays]);
  const then = (work: () => void) => () => {
    work();
    onClose();
  };
  const talks = [...(entries.length ? [{ id, entries }] : []), ...older];
  return (
    <>
      {!stays && <button type="button" className="scrim" aria-label="Menyuni yopish" tabIndex={-1} onClick={onClose} />}
      <nav ref={frame} className={stays ? 'talks-side stays' : 'talks-side'} tabIndex={-1} aria-label="Menyu" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
        <div className="between">
          <button type="button" className="side-row" onClick={then(newTalk)}>
            <MessageCirclePlus size={20} aria-hidden="true" /> <span>Yangi suhbat</span>
          </button>
          {!stays && (
            <button type="button" className="round-button" aria-label="Yopish" onClick={onClose}>
              <X size={20} aria-hidden="true" />
            </button>
          )}
        </div>
        <button type="button" className="side-row" disabled={busy} onClick={then(() => go('Tayyor ishlar', '/ishlar'))}>
          <FolderCheck size={20} aria-hidden="true" /> <span>Tayyor ishlar</span>
        </button>

        {talks.length > 0 && <h2>Suhbatlar</h2>}
        {talks.map((t) => (
          <button key={t.id} type="button" className="side-row" aria-current={t.id === id} onClick={then(() => t.id !== id && openTalk(t.id))}>
            <MessageCircle size={18} aria-hidden="true" /> <span>{titleOf(t.entries)}</span>
          </button>
        ))}
        {talks.length > 0 && (
          <button
            type="button"
            className="side-row"
            onBlur={() => setSure(false)}
            onClick={() => {
              if (sure) clearAllTalks();
              setSure(!sure);
            }}
          >
            <Trash2 size={18} aria-hidden="true" /> <span>{sure ? 'Ha, hammasi o‘chirilsin' : 'Suhbatlarni o‘chirish'}</span>
          </button>
        )}

        <h2>AI qanday ishlasin</h2>
        <Segments label="AI qanday ishlasin" options={[['ozi', 'O‘zi qiladi'], ['soraydi', 'Avval so‘raydi']] as const} value={mode} onChange={setMode} />
        <p className="muted">{mode === 'ozi' ? 'Aytganingizni darhol bajaradi. Yoqmasa, qaytarasiz.' : 'Har o‘zgarishdan oldin tugma chiqaradi.'}</p>

        <h2>Yordam</h2>
        {(
          [
            ['Material narxlari', '/materials', Tag],
            ['Kalkulyatorlar', '/tools/calc', Calculator],
            ['Maslahatlar', '/tools/guides', Lightbulb],
          ] as const
        ).map(([name, to, Icon]) => (
          <button key={to} type="button" className="side-row" disabled={busy} onClick={then(() => go(name, to))}>
            <Icon size={18} aria-hidden="true" /> <span>{name}</span>
          </button>
        ))}
        <button type="button" className="side-row" onClick={then(() => open('/stories'))}>
          <Images size={18} aria-hidden="true" /> <span>Mijozlar uylari</span>
        </button>
        <button type="button" className="side-row" onClick={then(() => open('/tools/help'))}>
          <LifeBuoy size={18} aria-hidden="true" /> <span>Odam bilan gaplashish</span>
        </button>
        {user.isAdmin && (
          <button type="button" className="side-row" onClick={() => navigate('/admin')}>
            <Settings size={18} aria-hidden="true" /> <span>Boshqaruv</span>
          </button>
        )}
        {onWeb() && (
          <button
            type="button"
            className="side-row"
            onClick={() => {
              if (guest) return void api.signInNow().then(() => window.location.reload(), () => undefined);
              // The next person in this browser should not read the talks.
              api.signOut();
              clearAllTalks();
              window.location.reload();
            }}
          >
            {guest ? <LogIn size={18} aria-hidden="true" /> : <LogOut size={18} aria-hidden="true" />}
            <span>{guest ? 'Telegram orqali kirish' : `Chiqish (${user.firstName})`}</span>
          </button>
        )}
      </nav>
    </>
  );
}
