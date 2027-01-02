/** What the AI chat can look up: the customer's own projects, prices, calculators and advice. Nothing here changes anything. */
import { Type, type FunctionDeclaration } from '@google/genai';
import { z } from 'zod';
import { CALCULATORS, calculateWith } from '../../shared/calculators.js';
import {
  CHAT_SECTIONS,
  PDF_NAMES,
  PDF_PARTS,
  bathProject,
  bathWish,
  ceilingOf,
  openSection,
  houseWish,
  joinWishes,
  wishText,
  tryWish,
  type BathWish,
  type ChatAction,
  type ChatInput,
  type ChatSection,
  type HouseWish,
} from '../../shared/chat.js';
import { LEVELS, LEVEL_NAMES, STYLES, projectInput, styleById, type LevelEstimate, type MaterialsData, type Project } from '../../shared/domain.js';
import { sizeText } from '../../shared/drawing.js';
import { estimate, isOfferStale, missingNames, packsNeeded, totalName } from '../../shared/estimate.js';
import { formatDate, formatNumber, formatRange, formatShort, formatSom } from '../../shared/format.js';
import { GUIDES } from '../../shared/guides.js';
import { adviceFor } from '../../shared/house-advice.js';
import { HALL_IDS } from '../../shared/hall-plan.js';
import { FOR_ENGINEER, quantities, roomRows } from '../../shared/house-lists.js';
import { FREE_NAMES } from '../../shared/free-edit.js';
import { FREE_SIDES } from '../../shared/free-plan.js';
import { ROOM_USES, ROOM_WORKS } from '../../shared/room-wish.js';
import { FRONTS, SHAPES, bedroomCount, frontOf, livingArea, makeHouse, plotSotix, type House } from '../../shared/house-maker.js';
import { materialInfo } from '../../shared/raw-materials.js';
import { THINGS, THING_KINDS } from '../../shared/yard-things.js';
import { FENCES, GATES } from '../../shared/fence-look.js';
import { COLOUR_NAMES, COVERS, FINISHES, ROOFS, ROOF_ADDS, ROOF_KINDS } from '../../shared/outside-look.js';
import { PLOT_SHAPES, isOwnShape, plotWords } from '../../shared/plot-shape.js';
import { makeYard, yardList } from '../../shared/yard.js';

export interface ChatFacts {
  data: MaterialsData;
  city: string;
  projects: Project[];
  /** Status of the last catalog order in words, empty without one. */
  order: string;
  now: Date;
  /** JPEGs in base64 that go along with the last message. `before`: they came with an earlier one. */
  photos?: { list: string[]; before: boolean };
  /** The talk is in the Telegram bot: it has buttons, no cards, and makes the house itself. */
  bot?: boolean;
}
/** `step`: what was done, in words for the customer. */
type Found = { answer: unknown; actions?: ChatAction[]; step?: string };
interface Tool {
  about: FunctionDeclaration;
  run: (args: unknown) => Found;
}

const text = (description: string) => ({ type: Type.STRING, description });
const number = (description: string) => ({ type: Type.NUMBER, description });
const oneOf = (values: readonly string[], description: string) => ({ type: Type.STRING, enum: [...values], description });
const open = (name: string, to: string): ChatAction => ({ kind: 'och', name, to });
const shown = (value: number) => formatNumber(value, 2);
/** "Pishiq g‘isht 250×120×65" on a button is enough as it is; what follows a comma is not. */
const short = (name: string) => name.split(',')[0] ?? name;
const notFound = (why: string): Found => ({ answer: { xato: why } });

const sums = (level: LevelEstimate) => ({
  nomi: totalName(level),
  jami: formatShort(level.total),
  materiallar: formatRange(level.materials),
  ishHaqi: formatRange(level.labour),
  narxiTopilmagan: missingNames(level),
});

/** Too small to have a place of their own in the list of the yard. */
const NO_SPOT = ['avtojoy', 'bog', 'gul'];

export function chatTools(asked: Pick<ChatInput, 'house' | 'parts'> & { auto?: boolean }, facts: ChatFacts): Map<string, Tool> {
  const { data, city, projects, now } = facts;
  let house = asked.house && makeHouse(asked.house);
  /** Everything the customer wished for in this one question. */
  let wished: HouseWish = {};
  let goal: string | undefined;
  const offersOf = (id: string) => data.offers.filter((o) => o.materialId === id).sort((a, b) => a.price - b.price);
  const samples = { ...(data.offers.some((o) => o.isDemo) && { diqqat: 'Narxlar NAMUNA, haqiqiy emas. Buni mijozga ayt.' }) };
  const labourNote = data.labour.some((l) => l.isDemo) ? 'Ish haqi namuna raqam, ustadan so‘rash kerak. Buni mijozga ayt.' : undefined;

  const tools: Record<string, Tool> = {
    narx: {
      about: {
        name: 'narx',
        description: 'Material narxi, do‘konlari va olishdagi maslahat. Aniq miqdorning puli kerak bo‘lsa, miqdor yoki qadoq ni ham ber.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            materiallar: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: text('Materiallar ro‘yxatidagi id'),
                  miqdor: number('Material birligida: kg, m², dona va hokazo'),
                  qadoq: number('Nechta qop, quti, dona'),
                },
                required: ['id'],
              },
            },
          },
          required: ['materiallar'],
        },
      },
      run(args) {
        const amount = z.number().positive().max(1e7).optional();
        const { materiallar } = z.object({ materiallar: z.array(z.object({ id: z.string(), miqdor: amount, qadoq: amount })).min(1).max(8) }).parse(args);
        const actions: ChatAction[] = [];
        const costs: (number | null)[] = [];
        const list = materiallar.map(({ id, miqdor, qadoq }) => {
          const material = data.materials.find((m) => m.id === id);
          if (!material) return { id, xato: 'Bunday material yo‘q' };
          actions.push(open(`${short(material.name)}: narx va do‘konlar`, `/materials/${id}`));
          const offers = offersOf(id);
          const packs = qadoq ? Math.ceil(qadoq) : miqdor ? packsNeeded(miqdor, material.packSize) : null;
          const cheapest = offers[0];
          if (packs) costs.push(cheapest ? packs * cheapest.price : null);
          return {
            nomi: material.name,
            qadogi: material.packName,
            ...(offers.length === 0 && { narxi: 'topilmagan, do‘kondan so‘rash kerak' }),
            takliflar: offers.slice(0, 4).map((o) => ({
              narx: `${formatSom(o.price)}${o.priceFrom ? ' dan' : ''}`,
              dokon: o.shopName,
              telefon: o.shopPhone,
              shahar: o.shopCity,
              mahsulot: o.product,
              sana: o.undated ? 'sanasi noma’lum' : formatDate(o.updatedAt),
              ...(isOfferStale(o, now) && { eskirgan: 'ha, do‘kondan qayta so‘rash kerak' }),
            })),
            ...(packs && { kerak: `${formatNumber(packs)} × ${material.packName}`, puli: cheapest ? `${formatSom(packs * cheapest.price)} dan` : 'narxi topilmagan' }),
            maslahat: materialInfo(material).tips,
          };
        });
        const known = costs.filter((x) => x !== null);
        return {
          answer: {
            shahar: city,
            materiallar: list,
            ...(known.length > 1 && { jami: `${formatSom(known.reduce((a, b) => a + b, 0))} dan${known.length < costs.length ? ', narxi topilmaganlari kirmagan' : ''}` }),
            yaqinDokonlar: list.some((x) => 'narxi' in x) ? data.localShops.slice(0, 6) : undefined,
            ...samples,
          },
          actions,
          step: `Narxni ko‘rdim: ${materiallar.flatMap(({ id }) => data.materials.find((m) => m.id === id)?.name.split(',')[0] ?? []).join(', ')}`,
        };
      },
    },

    hisobla: {
      about: {
        name: 'hisobla',
        description: 'Kalkulyator: biror ishga qancha material ketishini va pulini hisoblaydi. Aytilmagan maydonlar odatiy qiymatda qoladi.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            kalkulyator: oneOf(CALCULATORS.map((c) => c.id), 'Kalkulyatorlar ro‘yxatidagi id'),
            qiymatlar: {
              type: Type.ARRAY,
              items: { type: Type.OBJECT, properties: { maydon: text('Maydon kaliti'), qiymat: number('Shu maydonning o‘z birligida') }, required: ['maydon', 'qiymat'] },
            },
          },
          required: ['kalkulyator', 'qiymatlar'],
        },
      },
      run(args) {
        const { kalkulyator, qiymatlar } = z.object({ kalkulyator: z.string(), qiymatlar: z.array(z.object({ maydon: z.string(), qiymat: z.number() })).max(20) }).parse(args);
        const calculator = CALCULATORS.find((c) => c.id === kalkulyator);
        if (!calculator) return notFound('Bunday kalkulyator yo‘q');
        const given = qiymatlar.filter((x) => calculator.fields.some((f) => f.key === x.maydon));
        const values = { ...Object.fromEntries(calculator.fields.map((f) => [f.key, f.value])), ...Object.fromEntries(given.map((x) => [x.maydon, x.qiymat])) };
        const result = calculateWith(calculator, values);
        if ('error' in result) return notFound(result.error);
        const query = new URLSearchParams(given.map((x) => [x.maydon, String(x.qiymat)]));
        return {
          answer: {
            nomi: calculator.name,
            kiritilgan: calculator.fields.map((f) => `${f.label}: ${shown(values[f.key] ?? f.value)} ${f.unit}`),
            natija: result.lines.map((l) => {
              const material = data.materials.find((m) => m.id === l.materialId);
              const offer = material && offersOf(material.id)[0];
              const packs = material ? packsNeeded(l.value, material.packSize) : 0;
              return {
                nomi: l.label,
                miqdor: `${formatNumber(l.value, l.digits ?? 0)} ${l.unit}`,
                ...(material && material.packSize !== 1 && { qadoq: `${formatNumber(packs)} × ${material.packName}` }),
                ...(material && { puli: offer ? `${formatSom(packs * offer.price)} dan` : 'narxi topilmagan' }),
              };
            }),
            izoh: calculator.note,
            ...samples,
          },
          actions: [open(`${calculator.name} kalkulyatori`, `/tools/calc/${calculator.id}?${query}`)],
          step: `Hisobladim: ${calculator.name.toLowerCase()}`,
        };
      },
    },

    hammom_hisobi: {
      about: {
        name: 'hammom_hisobi',
        description: 'Yangi hammom ta’miri taxminan qancha turishi: uch xil darajada material, ish haqi va jami. Faqat mijoz o‘lchamni aytgan bo‘lsa chaqir.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            uzunlik: number('metr'),
            kenglik: number('metr'),
            balandlik: number('metr, aytilmasa berma'),
            tur: oneOf(['dush', 'vanna'], 'aytilmasa berma'),
            uslub: oneOf(STYLES.map((s) => s.id), STYLES.map((s) => `${s.id}: ${s.about}`).join(' ')),
          },
          required: ['uzunlik', 'kenglik'],
        },
      },
      run(args) {
        const given = z.object({ uzunlik: z.number(), kenglik: z.number(), balandlik: z.number().optional(), tur: z.string().optional(), uslub: z.string().optional() }).parse(args);
        const bath = bathWish.parse({ length: given.uzunlik, width: given.kenglik, height: given.balandlik, wet: given.tur, style: given.uslub });
        const room = bathRoom(bath, city);
        if (!room.success) return notFound(room.error.issues[0]?.message ?? 'O‘lcham noto‘g‘ri');
        if (data.offers.length === 0) return notFound('Bu shahar uchun narxlar yo‘q');
        const result = estimate(room.data, data, now);
        return {
          answer: {
            hammom: `${shown(bath.length)} × ${shown(bath.width)} m, ${room.data.wet}`,
            darajalar: LEVELS.map((l) => ({ daraja: LEVEL_NAMES[l], ...sums(result.levels[l]) })),
            olchamlar: { devorPlitkasi: `${shown(result.measures.wallArea)} m²`, pol: `${shown(result.measures.floorArea)} m²` },
            ogohlantirish: result.warnings,
            ishHaqiHaqida: labourNote,
            ...samples,
          },
          actions: [{ kind: 'hammom', name: 'Shu hammomga katalog tuzish', bath }],
          step: `Hammomni hisobladim: ${shown(bath.length)} × ${shown(bath.width)} m`,
        };
      },
    },

    loyihalarim: {
      about: {
        name: 'loyihalarim',
        description: 'Mijozning saqlangan hammom kataloglari (narxi, tanlovlari bilan), alohida xona va binolari, oxirgi katalog buyurtmasi holati.',
      },
      run() {
        const last = projects.slice(0, 5);
        return {
          answer: {
            hammomKataloglari: last.map((p) => ({
              id: p.id,
              xona: `${shown(p.input.length)} × ${shown(p.input.width)} m, balandligi ${shown(p.input.height)} m, ${p.input.wet}`,
              uslub: styleById(p.input.style).name,
              tanlanganDaraja: LEVEL_NAMES[p.input.level],
              darajalar: LEVELS.map((l) => ({ daraja: LEVEL_NAMES[l], ...sums(p.result.levels[l]) })),
              engQimmatlari: p.result.levels[p.input.level].lines
                .filter((l) => l.cost)
                .sort((a, b) => (b.cost?.max ?? 0) - (a.cost?.max ?? 0))
                .slice(0, 6)
                .map((l) => `${l.name}: ${formatNumber(l.packs)} × ${l.packName}, ${l.cost ? formatRange(l.cost) : ''}`),
              hisoblangan: formatDate(p.result.calculatedAt),
              byudjeti: p.aiDesign?.budget ? formatSom(p.aiDesign.budget) : undefined,
            })),
            boshqalari: asked.parts.map((p) => p.name),
            uy: house ? 'bor, uyim funksiyasidan ol' : 'yo‘q',
            oxirgiBuyurtma: facts.order || 'yo‘q',
            ishHaqiHaqida: last.length ? labourNote : undefined,
          },
          actions: [
            ...last.slice(0, 2).map((p) => open(`Hammom ${shown(p.input.length)} × ${shown(p.input.width)} m`, `/projects/${p.id}`)),
            ...asked.parts.slice(0, 2).map((p) => open(p.name, p.to)),
            open('Tayyor ishlarim', '/ishlar'),
          ],
          step: 'Saqlangan ishlaringizni ko‘rdim',
        };
      },
    },

    uyim: {
      about: {
        name: 'uyim',
        description: 'Mijoz tuzgan uyning aniq raqamlari.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            qism: oneOf(['umumiy', 'xonalar', 'materiallar', 'maslahat', 'hovli'], 'umumiy: o‘lcham va tanlovlar; xonalar: har xona o‘lchami; materiallar: butun uyga miqdor; maslahat: kamchiliklari va me’yor; hovli: hovlidagi ishlar'),
          },
          required: ['qism'],
        },
      },
      run(args) {
        if (!house) return { ...notFound('Mijozda hali uy loyihasi yo‘q'), actions: [openSection('uyim', false)] };
        const { qism } = z.object({ qism: z.enum(['umumiy', 'xonalar', 'materiallar', 'maslahat', 'hovli']) }).parse(args);
        if (qism === 'xonalar')
          return {
            answer: roomRows(house).map((r) => ({ xona: r.name, olcham: r.size, pol: `${shown(r.floor)} m², ${r.floorFinish}`, devor: `${shown(r.walls)} m², ${r.wallFinish}` })),
            actions: [open('Xonalar rejasi', '/house/plan')],
            step: 'Xonalarni o‘lchadim',
          };
        if (qism === 'materiallar')
          return {
            answer: { bolimlar: quantities(house).map((g) => ({ nomi: g.name, kerak: g.lines.map((l) => `${l.name}: ${formatNumber(l.value, l.digits)} ${l.unit}${l.packs ? ` (${l.packs})` : ''}`) })), eslatma: FOR_ENGINEER },
            actions: [open('Uyim materiallari', '/house/materials')],
            step: 'Uyga ketadigan materialni hisobladim',
          };
        if (qism === 'maslahat') {
          const list = adviceFor(house).slice(0, 10);
          return { answer: list.length ? list.map((a) => ({ nima: a.text, nega: a.why, tuzatish: a.fix?.name })) : 'Dastur kamchilik topmadi', actions: [open('Xonalar rejasida tuzatish', '/house/plan')], step: 'Uyni me’yor bilan solishtirdim' };
        }
        if (qism === 'hovli')
          return { answer: yardList(makeYard(house)).map((l) => `${l.name}: ${l.value}`), actions: [open('Hovlini ochish', '/house/plot')], step: 'Hovlini ko‘rdim' };
        return { answer: aboutHouse(house), actions: [open('Uyimni ochish', '/house')], step: 'Uyingizni ko‘rdim' };
      },
    },

    uyni_ozgartir: {
      about: {
        name: 'uyni_ozgartir',
        description:
          `Mijoz uyini yoki hovlisini o‘zgartirishni, yangi uy tuzishni yoki yer o‘lchamini aytib uy, fasad yoki hovli dizaynini so‘rasa chaqir. Hamma o‘zgarishni bitta chaqiruvda ber. Sig‘ish-sig‘masligini tekshiradi${asked.auto || facts.bot ? ' va o‘zgarishni darhol bajaradi.' : ' va mijozga tugma chiqaradi, uy faqat mijoz tugmani bosganda o‘zgaradi.'} Uyi yo‘q bo‘lsa, yer eni va uzunligi shart. 1 sotix = 100 m²: mijoz faqat sotix aytsa, odatiy tomonlarni ol (4 sotix 20×20, 6 sotix 20×30, 8 sotix 20×40, 10 sotix 25×40) va shuni ayt.`,
        parameters: {
          type: Type.OBJECT,
          properties: {
            yotoqxona: number('soni'),
            hammom: number('soni'),
            qavat: number('1 yoki 2'),
            uy_shakli: oneOf(SHAPES.map((s) => s.id), SHAPES.map((s) => `${s.id}: ${s.name}`).join(', ') + '. Tayyor shakl, qo‘lda chizilgani o‘chadi'),
            xonalar: {
              type: Type.ARRAY,
              description: 'Uy shakli va xonalarni erkin o‘zgartirish, aytilgan tartibda. Devorni chiqarsa uy shakli ham o‘zgaradi. Xona nomini uyim (xonalar) dan ol.',
              items: {
                type: Type.OBJECT,
                properties: {
                  ish: oneOf(ROOM_WORKS, 'qosh: yangi xona (turi, xohlasa xona va tomon: o‘sha xona yoniga); ol: xonani olib tashlash; olcham: xona eni yoki bo‘yi shuncha bo‘lsin; sur: xonaning shu tomondagi devorini metr qadar tashqariga, kichraytirish uchun manfiy; almashtir: ikki xona joyi; birlashtir: ikki xona bitta bo‘ladi; tur: xona vazifasi; uy: butun uyning eni yoki bo‘yi; yolak: yo‘lak butun uyda boshqacha tursin (yolak_turi)'),
                  xona: { type: Type.STRING, description: 'xona nomi' },
                  boshqa: { type: Type.STRING, description: 'ikkinchi xona nomi' },
                  tomon: oneOf(FREE_SIDES, 'old: ko‘cha, orqa: hovli, ong, chap: ko‘chadan qaraganda'),
                  turi: oneOf(ROOM_USES, ROOM_USES.map((u) => `${u}: ${FREE_NAMES[u]}`).join(', ')),
                  yolak_turi: oneOf(HALL_IDS, 'yolak ishi uchun. kondalang: uy eniga bitta tekis; boyiga: kirishdan hovligacha; burilgan: L shaklida; tarmoqli: T shaklida; kalta: chetki xonalarga yetmaydi; yoq: yo‘laksiz, mehmonxona orqali (faqat 1 qavat)'),
                  qavat: number('1 yoki 2'),
                  eni: number('chapdan o‘ngga, metr'),
                  boyi: number('hovlidan ko‘chaga, metr'),
                  metr: number('sur uchun'),
                },
                required: ['ish'],
              },
            },
            korinish: oneOf(FRONTS.map((f) => f.id), FRONTS.map((f) => `${f.id}: ${f.name}`).join(', ')),
            shift: number('balandligi, metr, 2.7 dan 3.3 gacha'),
            yer_eni: number('ko‘cha bo‘ylab, metr'),
            yer_uzunligi: number('ichkariga, metr'),
            hovliga_qosh: { type: Type.ARRAY, items: oneOf(THING_KINDS, 'hovlidagi narsa'), description: THING_KINDS.map((k) => `${k}: ${THINGS[k].name}`).join(', ') },
            hovlidan_ol: { type: Type.ARRAY, items: oneOf(THING_KINDS, 'hovlidagi narsa'), description: 'keraksiz narsalar' },
            tom: oneOf(ROOF_KINDS, ROOF_KINDS.map((k) => `${k}: ${ROOFS[k].name}`).join(', ')),
            tom_qiyaligi: number('gradus'),
            tom_qoplamasi: oneOf(COVERS.map((c) => c.id), COVERS.map((c) => `${c.id}: ${c.name}`).join(', ')),
            tom_rangi: oneOf(COLOUR_NAMES, 'tom rangi'),
            tomga_qosh: { type: Type.ARRAY, items: oneOf(Object.keys(ROOF_ADDS), 'tomdagi narsa'), description: Object.entries(ROOF_ADDS).map(([k, v]) => `${k}: ${v.name}`).join(', ') },
            devor_pardozi: oneOf(FINISHES.map((f) => f.id), 'uy devori: ' + FINISHES.map((f) => `${f.id}: ${f.words}`).join(', ')),
            devor_rangi: oneOf(COLOUR_NAMES, 'uy devori rangi'),
            rom_rangi: oneOf(COLOUR_NAMES, 'deraza romi rangi'),
            eshik_rangi: oneOf(COLOUR_NAMES, 'kirish eshigi rangi'),
            ayvon: { type: Type.BOOLEAN, description: 'old ayvon bo‘lsinmi' },
            yer_shakli: oneOf(PLOT_SHAPES.map((s) => s.id), PLOT_SHAPES.map((s) => `${s.id}: ${s.name}`).join(', ')),
            hovli_devori: oneOf(FENCES.map((f) => f.id), FENCES.map((f) => `${f.id}: ${f.name}`).join(', ')),
            hovli_devori_rangi: oneOf(COLOUR_NAMES, 'hovli devori rangi'),
            hovli_devori_balandligi: number('metr, 0.6 dan 3 gacha'),
            darvoza: oneOf(GATES.map((g) => g.id), GATES.map((g) => `${g.id}: ${g.name}`).join(', ')),
            darvoza_rangi: oneOf(COLOUR_NAMES, 'darvoza rangi'),
            darvoza_tomi: { type: Type.BOOLEAN, description: 'darvoza ustida kichik tom bo‘lsinmi' },
            darvoza_tomoni: oneOf(['chap', 'ong'], 'ko‘chadan qaraganda'),
            maqsad: oneOf(['uy', 'tashqi', 'hovli'], 'mijozga nima kerak: butun uy, faqat tashqi ko‘rinish yoki faqat hovli'),
          },
        },
      },
      run(args) {
        const given = z.object({ yotoqxona: z.number(), hammom: z.number(), qavat: z.number(), korinish: z.string(), uy_shakli: z.string(), xonalar: z.array(z.object({ ish: z.string(), xona: z.string().optional(), boshqa: z.string().optional(), tomon: z.string().optional(), turi: z.string().optional(), yolak_turi: z.string().optional(), qavat: z.number().optional(), eni: z.number().optional(), boyi: z.number().optional(), metr: z.number().optional() })), shift: z.number(), yer_eni: z.number(), yer_uzunligi: z.number(), maqsad: z.string(), hovliga_qosh: z.array(z.string()), hovlidan_ol: z.array(z.string()) }).partial().parse(args);
        const more = z.object({ tom: z.string(), tom_qiyaligi: z.number(), tom_qoplamasi: z.string(), tom_rangi: z.string(), tomga_qosh: z.array(z.string()), devor_pardozi: z.string(), devor_rangi: z.string(), rom_rangi: z.string(), eshik_rangi: z.string(), ayvon: z.boolean(), yer_shakli: z.string(), hovli_devori: z.string(), hovli_devori_rangi: z.string(), hovli_devori_balandligi: z.number(), darvoza: z.string(), darvoza_rangi: z.string(), darvoza_tomi: z.boolean(), darvoza_tomoni: z.string() }).partial().parse(args);
        const look = defined({ roof: more.tom, pitch: more.tom_qiyaligi === undefined ? undefined : Math.round(more.tom_qiyaligi), cover: more.tom_qoplamasi, roofColour: more.tom_rangi, roofAdd: more.tomga_qosh?.length ? more.tomga_qosh : undefined, finish: more.devor_pardozi, wallColour: more.devor_rangi, frameColour: more.rom_rangi, doorColour: more.eshik_rangi, porch: more.ayvon });
        const yardLook = defined({ plotShape: more.yer_shakli, fence: more.hovli_devori, fenceColour: more.hovli_devori_rangi, fenceHeight: more.hovli_devori_balandligi === undefined ? undefined : Math.round(more.hovli_devori_balandligi * 1000), gate: more.darvoza, gateColour: more.darvoza_rangi, gateRoof: more.darvoza_tomi, gateSide: more.darvoza_tomoni });
        const wish = houseWish.safeParse(
          defined({
            bedrooms: given.yotoqxona,
            bathrooms: given.hammom,
            storeys: given.qavat,
            shape: given.uy_shakli,
            rooms: given.xonalar?.length ? given.xonalar.map((x) => defined({ do: x.ish, room: x.xona, other: x.boshqa, side: x.tomon, use: x.turi, hall: x.yolak_turi, storey: x.qavat, w: x.eni, d: x.boyi, by: x.metr })) : undefined,
            front: given.korinish,
            ceiling: given.shift === undefined ? undefined : ceilingOf(given.shift),
            plotWidth: given.yer_eni,
            plotLength: given.yer_uzunligi,
            yardAdd: given.hovliga_qosh?.length ? given.hovliga_qosh : undefined,
            yardRemove: given.hovlidan_ol?.length ? given.hovlidan_ol : undefined,
            look: Object.keys(look).length ? look : undefined,
            yardLook: Object.keys(yardLook).length ? yardLook : undefined,
          }),
        );
        if (!wish.success) return notFound('Bunday qiymat mumkin emas: 1–2 qavat, yer tomoni 8–100 m, 1–8 yotoqxona, 1–4 hammom, hovliga faqat ro‘yxatdagi narsalar, tom, qoplama, pardoz, rang, hovli devori va darvoza faqat ro‘yxatdagi nom bilan, hovli devori 0,6–3 m, xonalarda ish, tomon va turi faqat ro‘yxatdagidek');
        if (Object.keys(wish.data).length === 0) return notFound('Nimani o‘zgartirish aytilmagan');
        if (!house && !(wish.data.plotWidth && wish.data.plotLength)) return { ...notFound('Mijozda uy yo‘q. Yangi uy uchun yer eni va uzunligini so‘ra'), actions: [openSection('uyim', false)] };
        // The customer's own house with everything asked so far: exactly what will be drawn.
        let all = joinWishes(wished, wish.data);
        let next = tryWish(asked.house ?? null, all);
        // A plot of other sizes is a new start: what was drawn by hand for the old one need not fit.
        if (typeof next === 'string' && asked.house && !all.rooms && all.plotWidth && all.plotLength) {
          all = { ...all, fresh: true };
          next = tryWish(asked.house, all);
        }
        if (typeof next === 'string') return notFound(next || `Bu o‘zgarish shu yerga yoki uyga sig‘maydi. ${(all.storeys ?? house?.input.storeys) === 2 ? 'Kamroq xona yoki kattaroq yer' : '2 qavat yoki kamroq xona'} taklif qil`);
        const spots = wish.data.yardAdd && makeYard(next).spots.map((s) => s.kind as string);
        const noPlace = (wish.data.yardAdd ?? []).filter((k) => !NO_SPOT.includes(k) && !spots?.includes(k));
        if (noPlace.length) return notFound(`Hovlida bo‘sh joy yo‘q: ${noPlace.map((k) => THINGS[k].name).join(', ')}. Hech narsa o‘zgarmadi. Boshqa narsani olib tashlashni yoki kamroq qo‘shishni taklif qil`);
        wished = all;
        goal = given.maqsad ?? goal ?? (Object.keys(wished).every((k) => k.startsWith('yard')) ? 'hovli' : Object.keys(wished).every((k) => k === 'look' || k === 'front') ? 'tashqi' : undefined);
        // What is looked up next is looked up in the new house.
        house = next;
        return {
          answer: {
            holat: facts.bot
              ? 'Sig‘di. Dastur bajardi, chizmalarini mijozga yuboradi'
              : asked.auto
                ? 'Sig‘adi, o‘zgarish bajarildi. Mijoz uni pastdagi kartada ko‘radi va qaytara oladi'
                : 'Sig‘adi. Hali o‘zgarmadi: mijoz pastdagi tugmani bosishi kerak',
            ...(all.fresh && { muhim: 'Eski uy bu yerga sig‘madi, o‘rniga yangi uy tuzildi. Buni mijozga ayt' + (facts.bot ? '' : ', eski uyni “Qaytarish” tugmasi qaytaradi') }),
            yangiUy: aboutHouse(next),
            ...(wish.data.yardAdd && { hovli: yardList(makeYard(next)).map((l) => `${l.name}: ${l.value}`) }),
          },
          actions: [{ kind: 'uy', name: asked.house ? `O‘zgartirish: ${wishText(wished)}` : `Uy tuzish: ${wishText(wished)}`, wish: wished, ...((goal === 'tashqi' || goal === 'hovli') && { goal }) }],
          step: 'Yerga va me’yorga sig‘ishini tekshirdim',
        };
      },
    },

    pdf_katalog: {
      about: {
        name: 'pdf_katalog',
        description: `Uyning PDF fayli. Faqat mijoz PDF, chizma yoki katalogni o‘zi so‘rasa chaqir. chizma: o‘lchamli chizmalar, shu zahoti tayyor. rasmli: rasmli to‘liq katalog, odatda bir kun ichida tayyor bo‘ladi. ${asked.auto ? 'Chaqirsang, ish darhol boshlanadi.' : 'Chaqirsang, mijozga tugma chiqadi.'}`,
        parameters: {
          type: Type.OBJECT,
          properties: {
            turi: oneOf(['chizma', 'rasmli'], 'aytilmasa chizma'),
            qism: oneOf(PDF_PARTS, PDF_PARTS.map((p) => `${p}: ${PDF_NAMES[p]}`).join(', ')),
          },
          required: ['turi'],
        },
      },
      run(args) {
        if (!house) return { ...notFound('Mijozda hali uy yo‘q. Avval uyni tuz'), actions: [openSection('uyim', false)] };
        const { turi, qism = 'uy' } = z.object({ turi: z.enum(['chizma', 'rasmli']), qism: z.enum(PDF_PARTS).optional() }).parse(args);
        const waits = turi === 'rasmli' && facts.order && /^(Navbatda|Chizilmoqda)/.test(facts.order);
        if (waits) return { ...notFound(`Oldingi buyurtma hali tayyorlanmoqda: ${facts.order}. Ikkinchisi u tugagach beriladi`), actions: [open('Katalog buyurtmasi', '/house/catalog')] };
        return {
          answer: turi === 'chizma' ? 'PDF pastdagi kartada ochiladi' : asked.auto ? 'Buyurtma beriladi. Tayyor bo‘lgach shu chatdagi “Tayyor ishlar”da va botda chiqadi' : 'Tugma qo‘yildi, buyurtmani mijoz tugma bilan beradi',
          actions: [{ kind: 'pdf', name: `${turi === 'chizma' ? 'Chizmalar PDF' : 'Rasmli katalog buyurtmasi'}: ${PDF_NAMES[qism]}`, what: turi, part: qism }],
        };
      },
    },

    maslahat: {
      about: {
        name: 'maslahat',
        description: `Ilovadagi tekshirilgan qo‘llanma: ${GUIDES.map((g) => `${g.id} (${g.title})`).join(', ')}.`,
        parameters: { type: Type.OBJECT, properties: { id: oneOf(GUIDES.map((g) => g.id), 'qo‘llanma') }, required: ['id'] },
      },
      run(args) {
        const guide = GUIDES.find((g) => g.id === (args as { id?: unknown } | undefined)?.id);
        if (!guide) return notFound('Bunday qo‘llanma yo‘q');
        return { answer: guide.parts, actions: [open(guide.title, `/tools/guides/${guide.id}`)], step: `Qo‘llanmani o‘qidim: ${guide.title}` };
      },
    },

    bolim: {
      about: {
        name: 'bolim',
        description: `Shu ishni javob tagida, chatning o‘zida ochadi: karta yoki tugma. Mijoz biror narsani ko‘rmoqchi, tanlamoqchi yoki qilmoqchi bo‘lsa chaqir. Bo‘limlar: ${Object.entries(CHAT_SECTIONS).map(([id, [, , about]]) => `${id} (${about})`).join('; ')}.`,
        parameters: { type: Type.OBJECT, properties: { id: oneOf(Object.keys(CHAT_SECTIONS), 'bo‘lim') }, required: ['id'] },
      },
      run(args) {
        const id = String((args as { id?: unknown } | undefined)?.id);
        if (!Object.hasOwn(CHAT_SECTIONS, id)) return notFound('Bunday bo‘lim yo‘q');
        return { answer: 'Tugma qo‘yildi', actions: [openSection(id as ChatSection, Boolean(house))] };
      },
    },
  };
  // The bot gives its PDFs with buttons of its own.
  return new Map(Object.entries(tools).filter(([name]) => !(facts.bot && name === 'pdf_katalog')));
}

/** A bathroom from what the customer has said; the rest is usual. */
export const bathRoom = (bath: BathWish, city: string) =>
  projectInput.safeParse(bathProject(city, bath));

/** Without the keys nobody filled in, so that they do not cover the usual values. */
function defined<T extends object>(value: T): Partial<T> {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as Partial<T>;
}

function aboutHouse(house: House) {
  const { input } = house;
  return {
    yer: `${isOwnShape(input) ? plotWords(input) : `${shown(input.plotWidth)} × ${shown(input.plotLength)} m`}, ${formatNumber(plotSotix(input), 1)} sotix`,
    uy: sizeText(house.outerW, house.outerD),
    qavat: input.storeys,
    yotoqxona: bedroomCount(input),
    hammom: house.floors.flatMap((f) => f.rooms).filter((r) => r.use === 'bathroom').length,
    xonalarMaydoni: `${formatNumber(livingArea(house), 1)} m²`,
    korinish: frontOf(house).name,
    shift: `${shown(house.tall.ceiling / 1000)} m`,
  };
}
