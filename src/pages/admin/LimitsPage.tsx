import type { ReactNode } from 'react';
import { formatNumber } from '../../../shared/format.js';
import { api } from '../../api/client.js';
import { Failed, Loading, Notice, Page } from '../../components/ui.js';
import { useAsync } from '../../hooks/useAsync.js';
import { formatTime } from './parts.js';

const MB = 1024 * 1024;
const megabytes = (bytes: number) => `${formatNumber(bytes / MB, bytes < 10 * MB ? 1 : 0)} MB`;
/** Free plan of Neon, https://neon.com/docs/introduction/plans ; read 2026-12-30. */
const NEON = { bytes: 1024 * MB, hours: 100, transferGb: 5 };
/** Free part of Cloudflare R2, https://developers.cloudflare.com/r2/pricing/ ; read 2027-01-02. */
const R2_GB = 10;
/** Hobby plan of Vercel, https://vercel.com/docs/plans/hobby ; read 2026-12-30. */
const VERCEL = [
  ['Protsessor vaqti', '4 soat'],
  ['Server chaqiruvi', '1 000 000 ta'],
  ['Trafik', '100 GB'],
] as const;
/** From here on it is time to act. */
const NEAR = 0.8;

const TABLES: Record<string, string> = {
  catalog_pictures: 'Chizilayotgan katalog rasmlari',
  catalog_orders: 'Buyurtmalar',
  projects: 'Hammom hisoblari',
  usage_events: 'So‘rovlar hisobi',
  users: 'Mijozlar',
  leads: 'Arizalar',
  prices: 'Narxlar',
  materials: 'Materiallar',
  stories: 'Mijozlar fikri',
  shops: 'Do‘konlar',
};

const Row = ({ name, about, value }: { name: string; about?: string; value: string }) => (
  <div className="row">
    <span className="row-text">
      <span>{name}</span>
      {about && <span className="muted">{about}</span>}
    </span>
    <span className="value">{value}</span>
  </div>
);
const Service = ({
  title,
  link,
  children,
  note,
}: {
  title: string;
  link?: readonly [string, string];
  children: ReactNode;
  note?: string;
}) => (
  <section className="group">
    <h2>{title}</h2>
    <div className="card rows">
      {children}
      {link && (
        <a className="row outside" href={link[1]} target="_blank" rel="noreferrer">
          {link[0]}
        </a>
      )}
    </div>
    {note && <p className="muted">{note}</p>}
  </section>
);

export function LimitsPage() {
  const { data, error, reload } = useAsync(api.adminLimits, 'limits');
  if (error) return <Failed text={error} onRetry={reload} />;
  if (!data) return <Loading />;
  const { database, storage, ai, perCustomer, drawing } = data;
  const part = database.bytes / NEON.bytes;
  return (
    <Page title="Limitlar" about="Ilova o‘zi o‘lchay olganlari raqam bilan, qolgani xizmatning o‘z sahifasida.">
      {part > NEAR && <Notice title="Baza to‘lib boryapti">Eski ma’lumotni tozalash yoki Neon tarifini oshirish kerak.{!storage.on && ' Avval rasmlar omborini ulang.'}</Notice>}
      <div className="tiles">
        <Service
          title="Neon baza"
          link={['Soat va trafikni Neon’da ko‘rish', 'https://console.neon.tech/app/projects']}
          note={`Bepul tarif: 1 GB joy, oyiga ${NEON.hours} hisoblash soati va ${NEON.transferGb} GB trafik.`}
        >
          <div className="row">
            <span className="row-text">
              <span>Band joy</span>
              <span className="muted">
                {megabytes(database.bytes)} / {megabytes(NEON.bytes)}
              </span>
              <progress className="wide" max={1} value={Math.min(1, part)} aria-label="Band joy" />
            </span>
          </div>
          {database.tables
            .filter((t) => t.bytes >= MB / 10)
            .map((t) => (
              <Row key={t.name} name={TABLES[t.name] ?? 'Boshqa'} value={megabytes(t.bytes)} />
            ))}
        </Service>
        <Service
          title="Rasmlar ombori"
          link={['Cloudflare’da ko‘rish', 'https://dash.cloudflare.com/?to=/:account/r2/overview']}
          note={
            storage.on
              ? `Katalog va mijozlar rasmlari shu yerda turadi, Neon’dan joy va trafik olmaydi. Bepul qismi: ${R2_GB} GB.`
              : 'Hozir rasmlar Neon bazada turibdi. Cloudflare R2 kalitlari Vercel’ga kiritilgach, ular o‘zi ko‘chadi.'
          }
        >
          <Row name="Holati" value={storage.on ? 'Ulangan' : 'Ulanmagan'} />
          {(storage.on || storage.files > 0) && (
            <Row name="Band joy" about={`${storage.files} ta rasm`} value={`${megabytes(storage.bytes)} / ${R2_GB} GB`} />
          )}
        </Service>
        <Service
          title="Gemini AI"
          link={['Qolgan limitni Google AI Studio’da ko‘rish', 'https://aistudio.google.com/usage']}
          note="Google bepul limitni faqat o‘z sahifasida ko‘rsatadi. Bu yerda ilova yuborgan so‘rovlar sanaladi."
        >
          <Row name="Holati" about={ai.model} value={ai.keys > 0 ? 'Ulangan' : 'Kalit kiritilmagan'} />
          {ai.keys > 0 && (
            <Row
              name="Kalitlar"
              about={ai.keys > 1 ? 'Birining limiti tugasa, keyingisi ishlaydi' : undefined}
              value={`${ai.keys} ta`}
            />
          )}
          <Row name="Bugun" value={`${ai.today} ta so‘rov`} />
          <Row name="30 kunda" value={`${ai.month} ta so‘rov`} />
          <Row name="Chat savollari, bugun" about="Bitta savolga 1–3 ta so‘rov ketadi" value={`${data.chat.today} ta`} />
          <Row name="Chat savollari, 30 kunda" value={`${data.chat.month} ta`} />
        </Service>
        <Service
          title="Vercel server"
          link={['Sarfni Vercel’da ko‘rish', 'https://vercel.com/dashboard/usage']}
          note="Bepul tarifning bir oylik chegarasi. Sarfni ilova o‘zi o‘qiy olmaydi."
        >
          {VERCEL.map(([name, value]) => (
            <Row key={name} name={name} value={value} />
          ))}
        </Service>
        <Service title="Rasm chizadigan kompyuter" note="Navbat turib qolsa, noutbukda boshlash.bat ni oching.">
          <Row name="Chizilishi kerak" value={`${drawing.waiting} ta rasm`} />
          {drawing.lastTaken && <Row name="Oxirgi marta ish olgan" value={formatTime(drawing.lastTaken)} />}
          <Row name="30 kunda yuborilgan katalog" value={`${data.month.sent} ta`} />
          <Row name="30 kunda chiqmagan" value={`${data.month.failed} ta`} />
        </Service>
        <Service title="Bitta mijozga bir kunda">
          <Row name="AI so‘rovi" about={`Bugun hammadan ${ai.today} ta`} value={`${perCustomer.ai} ta`} />
          <Row name="AI chat savoli" about={`Bugun hammadan ${data.chat.today} ta`} value={`${perCustomer.chat} ta`} />
          <Row name="Katalog hisobi" about={`Bugun hammadan ${data.today.catalog} ta`} value={`${perCustomer.catalog} ta`} />
          <Row name="PDF" about={`Bugun hammadan ${data.today.pdf} ta`} value={`${perCustomer.pdf} ta`} />
        </Service>
        <Service title="Notion">
          <Row name="Ilovaga ulanmagan" about="Ma’lumotlar Neon’da turadi, shuning uchun limiti yo‘q" value="" />
        </Service>
      </div>
    </Page>
  );
}
