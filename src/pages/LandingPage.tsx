import { ArrowRight, Send } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { formatNumber } from '../../shared/format.js';
import { api } from '../api/client.js';
import { FullscreenButton } from '../components/FullscreenButton.js';
import { Logo } from '../components/Logo.js';
import { useAsync } from '../hooks/useAsync.js';

const picture = (name: string) => `${import.meta.env.BASE_URL}sayt/${name}.webp`;

/** Pages of one real catalog, in the order the house is built. */
const STAGES = [
  ['xandaq', 'Xandaq', 'Eni, chuqurligi va ustun chuqurlari'],
  ['poydevor', 'Poydevor', 'Beton hajmi va ichidagi temir'],
  ['devor', 'Devor', 'G‘isht soni, eshik va deraza joylari'],
  ['yopma', 'Yopma', 'Zilzila belbog‘i va plita'],
  ['tom', 'Tom', 'Stropil, obreshetka va qiyalik'],
] as const;

const PARTS = [
  ['/start', 'Butun uy', 'Yer, reja, tashqi ko‘rinish va xonalar birga'],
  ['/start/interior', 'Bitta xona', 'Devor, pol, gilam va mebel 3D da'],
  ['/start/building', 'Bitta bino', 'Garaj, yozgi oshxona, tandir, hovuz'],
  ['/catalogs', 'Hammom', 'Jihoz, material, narx va ish tartibi'],
  ['/tools/calc', 'Material hisobi', 'G‘isht, beton, plitka, bo‘yoq'],
  ['/materials', 'Narxlar', 'Do‘konlar va telefon raqamlari'],
] as const;

const QUESTIONS = [
  ['Pul to‘lanadimi?', 'Yo‘q. Loyiha tuzish ham, PDF katalog ham hozir bepul.'],
  ['Shu loyiha bilan qurilishni boshlasa bo‘ladimi?', 'Bu eskiz loyiha. Poydevor, temir va tom o‘lchamlari odatiy qiymatlar, ularni qurilishdan oldin arxitektor va muhandis tasdiqlashi shart.'],
  ['Telegram shartmi?', 'Uyni brauzerda kirmasdan ham tuzasiz. Telegram katalogni olish va hammom smetasini saqlash uchun kerak.'],
  ['Katalog qachon tayyor bo‘ladi?', 'Chizmalarni darhol olasiz. Rasmli to‘liq katalog odatda bir kun ichida Telegramga keladi.'],
] as const;

/** A smaller number says nothing to a newcomer; the home screen shows it always. */
const FEW = 10;

/** The first thing in a browser: what this is and what one gets. The app opens from every part of it. */
export function LandingPage({ onEnter }: { onEnter: () => void }) {
  const navigate = useNavigate();
  // Extras: the page is complete without the server.
  const people = useAsync(api.home, 'landing').data?.people ?? 0;
  const bot = useAsync(api.config, 'landing').data?.botUsername;
  const open = (to: string) => {
    onEnter();
    navigate(to);
  };
  const enter = (
    <button type="button" className="button main" onClick={() => open('/')}>
      Ilovani ochish <ArrowRight size={20} aria-hidden="true" />
    </button>
  );
  return (
    <div className="landing">
      <header className="landing-top">
        <Logo />
        <nav aria-label="Sahifa bo‘limlari">
          {[
            ['bosqichlar', 'Katalog'],
            ['bolimlar', 'Bo‘limlar'],
            ['savollar', 'Savollar'],
          ].map(([id, name]) => (
            // Not a link: the address after # belongs to the app.
            <button key={id} type="button" onClick={() => document.getElementById(id!)?.scrollIntoView({ behavior: 'smooth' })}>
              {name}
            </button>
          ))}
        </nav>
        <FullscreenButton />
        <button type="button" className="plain-button" onClick={() => open('/')}>
          Ilova
        </button>
      </header>

      <main>
        <section className="hero">
          <img src={picture('uy')} srcSet={`${picture('uy-kichik')} 900w, ${picture('uy')} 1920w`} sizes="100vw" alt="Dasturda tuzilgan ikki qavatli uy, ayvon va hovli" />
          <div className="hero-text">
            <h1>Uyingizni qurishdan oldin ko‘ring</h1>
            <p>Yer o‘lchamini kiriting. Reja, tashqi ko‘rinish, xonalar va hovlini o‘zingiz tanlaysiz, tayyor loyiha PDF katalog bo‘lib keladi.</p>
            <div className="hero-actions">
              {enter}
              {people >= FEW && <span>{formatNumber(people)} odam foydalandi</span>}
            </div>
          </div>
        </section>

        <section className="band paper" id="bosqichlar">
          <div className="band-in">
            <h2>Katalog uyni yerdan tomgacha ko‘rsatadi</h2>
            <p className="lead">Har bosqichda o‘lchamlar, material miqdori va ustaga tushunarli chizma bor.</p>
            <ol className="stages">
              {STAGES.map(([id, name, about]) => (
                <li key={id}>
                  <img src={picture(id)} alt="" loading="lazy" width="900" height="576" />
                  <b>{name}</b>
                  <span>{about}</span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="band">
          <div className="band-in">
            <h2>Ichini ham, hovlini ham bezaysiz</h2>
            <p className="lead">Devor rangi, pol, eshik, gilam va mingdan ortiq mebel modeli. Telefonda tanlaganingiz katalogda ham xuddi shunday chiqadi.</p>
            <div className="gallery">
              {[
                ['mehmonxona', 'Mehmonxona'],
                ['yotoqxona', 'Yotoqxona'],
                ['hovli', 'Hovli'],
              ].map(([id, name]) => (
                <figure key={id}>
                  <img src={picture(id!)} alt={`${name}, dastur chizgan rasm`} loading="lazy" />
                  <figcaption>{name}</figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>

        <section className="band tint" id="bolimlar">
          <div className="band-in">
            <h2>Faqat keragini olsangiz ham bo‘ladi</h2>
            <div className="parts">
              {PARTS.map(([to, name, about]) => (
                <button key={to} type="button" onClick={() => open(to)}>
                  <span>
                    <b>{name}</b>
                    <span>{about}</span>
                  </span>
                  <ArrowRight size={22} aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="band" id="savollar">
          <div className="band-in questions">
            <h2>Ko‘p so‘raladigan savollar</h2>
            <dl>
              {QUESTIONS.map(([q, a]) => (
                <div key={q}>
                  <dt>{q}</dt>
                  <dd>{a}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      </main>

      <footer className="landing-end">
        <div className="band-in">
          <p>Uyingiz qanday bo‘lishini bugun ko‘ring</p>
          <div className="hero-actions">
            {enter}
            {bot && (
              <a href={`https://t.me/${bot}`} target="_blank" rel="noreferrer">
                <Send size={18} aria-hidden="true" /> Telegram bot
              </a>
            )}
          </div>
          <small>AI HOME. Sahifadagi rasmlar dasturning o‘zida chizilgan, haqiqiy uylar surati emas.</small>
        </div>
      </footer>
    </div>
  );
}
