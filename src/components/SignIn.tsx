import { Send } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { SessionUser, WebLogin } from '../../shared/domain.js';
import { ApiClientError, api, errorText } from '../api/client.js';
import { Button, Spinner } from './Button.js';
import { Problem } from './ui.js';

const EVERY = 2000;

/** Telegram says who the customer is: the bot asks for the number shown here. No password, no form. */
export function SignIn({ onDone, onClose }: { onDone: (user: SessionUser) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [login, setLogin] = useState<WebLogin | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => dialog.current?.showModal(), []);
  useEffect(() => {
    let over = false;
    let timer = 0;
    setLogin(null);
    setProblem(null);
    const ask = async (at: WebLogin) => {
      if (over) return;
      try {
        // A page in the background waits: the customer is in Telegram now.
        const user = document.hidden ? null : await api.checkWebLogin(at);
        if (over) return;
        if (user) return done.current(user);
      } catch (e) {
        if (over) return;
        // A short loss of the connection is not the end of it.
        if (!(e instanceof ApiClientError) || (e.status !== 0 && e.status < 500)) return setProblem(errorText(e));
      }
      timer = window.setTimeout(() => void ask(at), EVERY);
    };
    api
      .startWebLogin()
      .then((at) => {
        if (over) return;
        setLogin(at);
        timer = window.setTimeout(() => void ask(at), EVERY);
      })
      .catch((e: unknown) => !over && setProblem(errorText(e)));
    return () => {
      over = true;
      window.clearTimeout(timer);
    };
  }, [round]);

  return (
    <dialog ref={dialog} className="sign-in" aria-labelledby="sign-in-title" onCancel={(e) => (e.preventDefault(), onClose())}>
      <h2 id="sign-in-title">Telegram orqali kirish</h2>
      <p className="muted">Katalogingiz Telegramga PDF bo‘lib boradi, shuning uchun kimligingizni bot tasdiqlaydi. Parol kerak emas.</p>
      {problem ? (
        <>
          <Problem text={problem} />
          <Button onClick={() => setRound(round + 1)}>Yangi kod olish</Button>
        </>
      ) : !login ? (
        <div className="sign-in-wait" role="status" aria-label="Yuklanmoqda">
          <Spinner />
        </div>
      ) : (
        <>
          <div className="sign-in-number">
            <span className="muted">Botda shu raqamni tanlang</span>
            <b>{login.number}</b>
          </div>
          <a className="button main" href={`https://t.me/${login.botUsername}?start=kirish_${login.code}`} target="_blank" rel="noreferrer">
            <Send size={20} aria-hidden="true" /> Botni ochish
          </a>
          <p className="muted">
            Telegram boshqa telefonda bo‘lsa, undan <b>@{login.botUsername}</b> ga <b className="number">{login.code}</b> deb yozing.
          </p>
        </>
      )}
      <Button mode="text" onClick={onClose}>
        Hozir emas
      </Button>
    </dialog>
  );
}
