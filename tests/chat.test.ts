import { ApiError, type Content, type GenerateContentParameters, type GoogleGenAI } from '@google/genai';
import { describe, expect, it } from 'vitest';
import { NOT_DONE, NO_SUM, claimsWork, geminiChat, inventedSums } from '../server/services/chat.js';
import { chatTools, type ChatFacts } from '../server/services/chat-tools.js';
import { chatInput, cardOf, joinWishes, openSection, wishedHouse, type ChatRequest } from '../shared/chat.js';
import { DEMO_LABOUR, DEMO_MATERIALS } from '../shared/demo-data.js';
import type { Offer } from '../shared/domain.js';
import { bedroomCount, type HouseInput } from '../shared/house-maker.js';
import { RAW_MATERIALS } from '../shared/raw-materials.js';

const now = new Date('2027-01-01T08:00:00Z');
const offer = (materialId: string, price: number): Offer => ({ materialId, price, shopId: 's', shopName: 'Do‘kon', shopPhone: '+998900000000', updatedAt: now.toISOString(), isDemo: false });
const facts: ChatFacts = {
  data: { materials: [...DEMO_MATERIALS, ...RAW_MATERIALS], offers: [offer('sement', 65_000), offer('qum', 180_000)], labour: DEMO_LABOUR.map((l) => ({ ...l, isDemo: true, updatedAt: now.toISOString() })), localShops: [] },
  city: 'Qo‘qon',
  projects: [],
  order: '',
  now,
};
const house: HouseInput = { plotLength: 30, plotWidth: 20, storeys: 1, bedrooms: 3, front: 'zamonaviy' };
const asked = (text: string, more: Partial<ChatRequest> = {}) => chatInput.parse({ messages: [{ from: 'men', text }], city: 'Qo‘qon', consent: true, ...more });
const plain = (x: unknown) => JSON.stringify(x).replace(/\u00a0/g, ' ');

type Say = { call: [string, object] } | { say: string } | { fail: number };
/** A model that says what is written here, one thing a request. */
function model(...script: Say[]) {
  const requests: GenerateContentParameters[] = [];
  const ai = {
    models: {
      generateContent: async (request: GenerateContentParameters) => {
        requests.push({ ...request, contents: [...(request.contents as Content[])] });
        const next = script.shift()!;
        if ('fail' in next) throw new ApiError({ message: 'x', status: next.fail });
        const part = 'say' in next ? { text: next.say } : { functionCall: { id: '1', name: next.call[0], args: next.call[1] }, thoughtSignature: 'imzo' };
        return { candidates: [{ content: { role: 'model', parts: [part] } }], functionCalls: 'say' in next ? undefined : [part.functionCall] };
      },
    },
  } as unknown as GoogleGenAI;
  return { requests, chat: geminiChat((use) => use(ai), 'm') };
}

describe('AI chat', () => {
  it('looks the price up, gives the signature back and offers the page', async () => {
    const { chat, requests } = model({ call: ['narx', { materiallar: [{ id: 'sement', qadoq: 10 }] }] }, { say: '**10 qop** sement 650 000 so‘m dan.' });
    const answer = await chat(asked('10 qop sement qancha?'), facts);
    expect(answer.text).toBe('10 qop sement 650 000 so‘m dan.');
    expect(answer.actions).toEqual([{ kind: 'och', name: 'Sement M400: narx va do‘konlar', to: '/materials/sement' }]);
    const sent = requests[1]!.contents as Content[];
    expect(sent[1]!.parts![0]).toMatchObject({ thoughtSignature: 'imzo' });
    expect(plain(sent[2])).toContain('650 000 so‘m dan');
  });
  it('never shows a sum the program did not give', async () => {
    const second = model({ say: 'Taxminan 900 ming so‘m.' }, { call: ['narx', { materiallar: [{ id: 'qum' }] }] }, { say: 'Qum 180 000 so‘m dan.' });
    expect((await second.chat(asked('Qum qancha?'), facts)).text).toBe('Qum 180 000 so‘m dan.');
    const stubborn = model({ say: 'Taxminan 900 ming so‘m.' }, { say: '900 000 so‘m.' });
    expect(await stubborn.chat(asked('Qum qancha?'), facts)).toMatchObject({ text: NO_SUM, actions: [{ to: '/materials' }] });
  });
  it('tells sums from other numbers', () => {
    const known = 'jami 21,3 – 27,9 mln so‘m, qop 65 000 so‘m, M400';
    expect(inventedSums('21,3 dan 27,9 mln so‘mgacha. 50 kg qop 65 ming so‘m, 2,7 m, 10 dona.', known)).toEqual([]);
    expect(inventedSums('21 297 000 – 27 913 000 so‘m', known)).toEqual([]);
    expect(inventedSums('30–35 mln so‘m', known)).toEqual([30e6, 35e6]);
    expect(inventedSums('400 000 сум', known)).toEqual([400_000]);
  });
  it('stops a model that only asks', async () => {
    const { chat, requests } = model(...Array.from({ length: 4 }, () => ({ call: ['loyihalarim', {}] }) as Say), { say: 'Loyihangiz yo‘q.' });
    expect((await chat(asked('Loyiham?'), facts)).text).toBe('Loyihangiz yo‘q.');
    expect(requests).toHaveLength(5);
  });
  it('looks at every photo, and in the bot says that the house is made', async () => {
    const { chat, requests } = model({ call: ['uyni_ozgartir', { yer_eni: 20, yer_uzunligi: 30 }] }, { say: 'Uyingiz tayyor.' });
    await chat(asked('Shu yerga uy tuz'), { ...facts, bot: true, photos: { list: ['AA==', 'BB=='], before: true } });
    expect((requests[0]!.contents as Content[])[0]!.parts!.map((p) => p.inlineData?.data ?? p.text)).toEqual(['AA==', 'BB==', 'Shu yerga uy tuz']);
    expect(String(requests[0]!.config?.systemInstruction)).toMatch(/Telegram botda[^]*oldinroq yuborilgan/);
    expect(plain(requests[1]!.contents)).toContain('Dastur bajardi');
    // Its PDFs come from its own buttons; what it only says it did is caught there too.
    expect(plain(requests[0]!.config?.tools)).not.toContain('pdf_katalog');
    expect(String(requests[0]!.config?.systemInstruction)).not.toContain('Kim bajaradi');
    const lazy = { say: 'Hovliga garaj qo‘shdim.' };
    expect((await model(lazy, lazy).chat(asked('garaj qo‘sh', { house }), { ...facts, bot: true })).text).toBe(NOT_DONE);
  });
  it('never speaks of a button that is not there', async () => {
    const question = asked('menga 10 sotok li uy uchun tashqi hovli dizayni kerak');
    const words = 'Hovlingizni loyihalash uchun quyidagi tugmani bosing.';
    const second = model({ say: words }, { call: ['uyni_ozgartir', { yer_eni: 25, yer_uzunligi: 40, maqsad: 'hovli' }] }, { say: words });
    expect((await second.chat(question, facts)).actions).toEqual([{ kind: 'uy', name: 'Uy tuzish: yer 25 × 40 m', wish: { plotWidth: 25, plotLength: 40 }, goal: 'hovli' }]);
    expect(second.requests.map((r) => r.config?.toolConfig?.functionCallingConfig?.mode)).toEqual([undefined, 'ANY', undefined]);
    // It still does not: the words choose, also for a short second question.
    const talk = asked('x', { messages: [{ from: 'men', text: 'hovli dizayni kerak' }, { from: 'ai', text: words }, { from: 'men', text: 'qani bolimlar' }] });
    const stubborn = 'Kerakli joyni ochish uchun quyidagi bo‘limga o‘ting.';
    expect((await model({ say: stubborn }, { say: stubborn }).chat(talk, facts)).actions).toEqual([{ kind: 'och', name: 'Hovli loyihasini boshlash', to: '/start?goal=hovli' }]);
    expect((await model({ say: stubborn }, { say: stubborn }).chat({ ...talk, house }, facts)).actions).toMatchObject([{ to: '/house/plot' }]);
    expect((await model({ say: stubborn }, { say: stubborn }).chat(asked('qani'), facts)).actions).toMatchObject([{ to: '/start' }]);
  });
  it('opens the work inside the talk, or the start of it without a house', () => {
    expect(cardOf('/house/plot', true)).toEqual({ card: 'uy', tab: 'hovli' });
    expect(cardOf('/house/edit', true)).toEqual({ card: 'uy', tab: 'olcham' });
    expect(cardOf('/house/new', true)).toEqual({ card: 'uy', tab: 'olcham' });
    expect(cardOf('/house/new', false)).toEqual({ card: 'boshlash', goal: 'uy' });
    expect(cardOf('/house/design', true)).toEqual({ card: 'uy', tab: 'ichi' });
    expect(cardOf('/house/plot', false)).toEqual({ card: 'boshlash', goal: 'hovli' });
    expect(cardOf('/house/catalog', false)).toEqual({ card: 'boshlash', goal: 'uy' });
    expect(cardOf('/start?goal=tashqi', false)).toEqual({ card: 'boshlash', goal: 'tashqi' });
    expect(cardOf('/start?goal=uy', true)).toEqual({ card: 'uy', tab: 'reja' });
    expect(cardOf('/materials/sement', false)).toEqual({ card: 'narx', id: 'sement' });
    expect(cardOf('/materials', true)).toEqual({ card: 'royxat', list: 'narxlar' });
    expect(cardOf('/projects/a', false)).toEqual({ card: 'hammom', id: 'a' });
    expect(cardOf('/ishlar', false)).toEqual({ card: 'ishlar' });
    expect(cardOf('/pdf/hovli', true)).toEqual({ card: 'pdf', part: 'hovli' });
    expect(openSection('tayyor-ishlar', false)).toMatchObject({ to: '/ishlar' });
    // These open over the talk.
    for (const to of ['/new?step=2', '/tools/calc/boyoq?area=30', '/projects/a/edit', '/room/oshxona', '/stories']) expect(cardOf(to, true), to).toBeNull();
  });
  it('does several pieces of work at once and tells what it did', async () => {
    const { chat, requests } = model(
      { call: ['uyni_ozgartir', { yer_eni: 20, yer_uzunligi: 40, qavat: 2 }] },
      { call: ['uyni_ozgartir', { hovliga_qosh: ['tandir'] }] },
      { call: ['uyim', { qism: 'umumiy' }] },
      { call: ['pdf_katalog', { turi: 'chizma' }] },
      { say: 'Uyni tuzdim, hovliga tandir qo‘shdim.' },
    );
    const answer = await chat(asked('uy tuz, tandir qo‘sh, chizmasini ber', { auto: true }), facts);
    expect(answer.actions).toMatchObject([{ kind: 'uy', wish: { plotWidth: 20, plotLength: 40, storeys: 2, yardAdd: ['tandir'] } }, { kind: 'pdf', what: 'chizma', part: 'uy' }, { kind: 'och' }]);
    expect(answer.steps).toEqual(['Yerga va me’yorga sig‘ishini tekshirdim', 'Uyingizni ko‘rdim']);
    // What is looked up after a change is the changed house.
    expect(plain((requests[3]!.contents as Content[]).at(-1))).toContain('"qavat":2');
    expect(String(requests[0]!.config?.systemInstruction)).toContain('darhol o\'zing bajar');
  });
  it('never says it did what it did not', async () => {
    expect(claimsWork('Hovliga garaj qo‘shdim.')).toBe(true);
    expect(claimsWork('Garaj qo‘shsangiz bo‘ladi. Nimani o‘zgartirish kerak?')).toBe(false);
    const lazy = { say: 'Hovliga garaj qo‘shdim.' };
    const second = model(lazy, { call: ['uyni_ozgartir', { hovliga_qosh: ['tandir'] }] }, lazy);
    expect((await second.chat(asked('garaj qo‘sh', { auto: true, house }), facts)).actions).toMatchObject([{ kind: 'uy', goal: 'hovli' }]);
    expect(await model(lazy, lazy).chat(asked('garaj qo‘sh', { auto: true, house }), facts)).toMatchObject({ text: NOT_DONE, actions: [] });
  });
  it('looks at the photo alone when it does not go through with the functions', async () => {
    const withPhoto: ChatFacts = { ...facts, bot: true, photos: { list: ['AA=='], before: false } };
    const talk = (...script: Say[]) => {
      const { chat, requests } = model(...script);
      return { requests, answer: chat(asked('Shu uyni bitmagan rasmi', { house }), withPhoto) };
    };
    for (const first of [{ fail: 400 }, { say: '' }]) {
      const { requests, answer } = talk(first, { say: 'Bitmagan g‘isht uy ko‘rinyapti.' }, { say: 'Bu bitmagan uy. Tomdan boshlaymizmi?' });
      expect((await answer).text).toBe('Bu bitmagan uy. Tomdan boshlaymizmi?');
      expect(requests[1]!.config?.tools).toBeUndefined();
      expect(plain(requests[1]!.contents)).toContain('"data":"AA=="');
      expect(plain(requests[2]!.contents)).toMatch(/Bitmagan g‘isht uy.*Shu uyni bitmagan rasmi/);
      expect(plain(requests[2]!.contents)).not.toContain('inlineData');
    }
    // The talk itself does not work either: what was seen is the answer.
    expect((await talk({ fail: 400 }, { say: 'Bitmagan uy.' }, { fail: 400 }).answer).text).toBe('Bitmagan uy.');
    // Nothing helps, and a used up key goes on to the next key.
    await expect(talk({ fail: 400 }, { fail: 400 }).answer).rejects.toMatchObject({ status: 400 });
    const used = talk({ fail: 429 });
    await expect(used.answer).rejects.toMatchObject({ status: 429 });
    expect(used.requests).toHaveLength(1);
  });
  it('asks once more when Google itself fails', async () => {
    const { chat, requests } = model({ fail: 503 }, { say: 'Salom.' });
    expect((await chat(asked('Salom'), facts)).text).toBe('Salom.');
    expect(requests).toHaveLength(2);
  });
  it('shows no addresses of buttons', async () => {
    const said = async (say: string) => (await model({ say }).chat(asked('hovli'), facts)).text;
    expect(await said('Hovli tayyor.\n\n[Hovlini ko‘rish](bolim://yangi-loyiha)')).toBe('Hovli tayyor.');
    expect(await said('Avval [hovlini](bolim://hovli) ko‘ring.')).toBe('Avval hovlini ko‘ring.');
  });
  it('puts things into the yard and takes them out', () => {
    const own: HouseInput = { ...house, yard: { things: { tandir: { x: 1000, y: 2000 }, hovuz: {} } } };
    expect(wishedHouse(own, { yardAdd: ['tandir', 'garaj'], yardRemove: ['hovuz'] })!.input.yard!.things).toEqual({ tandir: { x: 1000, y: 2000 }, hovuz: false, garaj: {} });
    expect(joinWishes({ storeys: 2, yardAdd: ['garaj', 'hovuz'] }, { storeys: 1, yardRemove: ['hovuz'] })).toEqual({ storeys: 1, yardAdd: ['garaj'], yardRemove: ['hovuz'] });
    const full = chatTools(asked('x', { house: { ...house, plotWidth: 14, plotLength: 18 } }), facts).get('uyni_ozgartir')!.run({ hovliga_qosh: ['molxona', 'hovuz', 'oshxona', 'maydoncha', 'issiqxona', 'garaj', 'tovuqxona'] });
    expect(plain(full.answer)).toContain('joy yo‘q');
    expect(full.actions).toBeUndefined();
  });
  it('survives a wrong call', async () => {
    const { chat, requests } = model({ call: ['narx', {}] }, { call: ['yoq', {}] }, { say: 'Aniqroq yozing.' });
    await chat(asked('?'), facts);
    expect(plain((requests[2]!.contents as Content[]).map((c) => c.parts))).toMatch(/xato.*xato/);
  });

  it('works with the customer’s house and its sections', () => {
    const tools = chatTools(asked('x', { house }), facts);
    const use = (name: string, args: object = {}) => tools.get(name)!.run(args);
    for (const qism of ['umumiy', 'xonalar', 'materiallar', 'maslahat', 'hovli']) expect(plain(use('uyim', { qism }).answer)).not.toContain('xato');
    expect(plain(use('uyim', { qism: 'umumiy' }).answer)).toContain('"yotoqxona":3');
    expect(use('uyni_ozgartir', { yotoqxona: 4, korinish: 'milliy' }).actions).toEqual([{ kind: 'uy', name: 'O‘zgartirish: 4 yotoqxona, “Milliy, ayvonli” ko‘rinish', wish: { bedrooms: 4, front: 'milliy' } }]);
    expect(plain(use('uyni_ozgartir', { qavat: 5 }).answer)).toContain('xato');
    expect(use('hisobla', { kalkulyator: 'boyoq', qiymatlar: [{ maydon: 'area', qiymat: 30 }] }).actions).toEqual([{ kind: 'och', name: 'Bo‘yoq kalkulyatori', to: '/tools/calc/boyoq?area=30' }]);
    expect(use('hammom_hisobi', { uzunlik: 2.5, kenglik: 2 }).actions).toEqual([{ kind: 'hammom', name: 'Shu hammomga katalog tuzish', bath: { length: 2.5, width: 2 } }]);
    expect(plain(use('hammom_hisobi', { uzunlik: 1.5, kenglik: 1.5, tur: 'vanna' }).answer)).toContain('sig‘maydi');
    const empty = chatTools(asked('x'), facts);
    expect(empty.get('uyim')!.run({ qism: 'umumiy' }).actions).toMatchObject([{ to: '/start?goal=uy' }]);
    expect(empty.get('uyni_ozgartir')!.run({ yotoqxona: 4, qavat: 2, yer_eni: 20, yer_uzunligi: 40 }).actions?.[0]?.name).toBe('Uy tuzish: yer 20 × 40 m, 2 qavat, 4 yotoqxona');
  });
  it('moves walls and rooms by words, one call after another', () => {
    const tools = chatTools(asked('x', { house }), facts);
    const use = (args: object) => tools.get('uyni_ozgartir')!.run(args);
    expect(plain(use({ xonalar: [{ ish: 'sur', xona: 'Mehmonxona', tomon: 'old', metr: 1 }] }).answer)).not.toContain('xato');
    const last = use({ yotoqxona: 4 }).actions?.[0];
    expect(last).toMatchObject({ kind: 'uy', wish: { rooms: [{ do: 'sur', by: 1 }, { do: 'soni', use: 'bedroom', count: 4 }] } });
    expect(plain(use({ xonalar: [{ ish: 'ol', xona: 'Sauna' }] }).answer)).toContain('Mehmonxona');
    expect(plain(use({ xonalar: [{ ish: 'uchir', xona: 'Oshxona' }] }).answer)).toContain('xato');
  });
  it('changes only what was asked', () => {
    const own: HouseInput = { ...house, ceiling: 3000, yard: { home: { x: 3000, y: 5000 } } };
    const next = wishedHouse(own, { bedrooms: 4 })!;
    expect(bedroomCount(next.input)).toBe(4);
    expect(next.input).toMatchObject({ ceiling: 3000, yard: own.yard, front: 'zamonaviy', plotWidth: 20 });
    expect(bedroomCount(wishedHouse(own, { bedrooms: 5, storeys: 2 })!.input)).toBe(5);
    expect(wishedHouse(own, { bathrooms: 2 })!.floors[0]!.rooms.filter((r) => r.use === 'bathroom')).toHaveLength(2);
    expect(wishedHouse(null, { bedrooms: 4 })).toBeNull();
    expect(wishedHouse(own, { plotWidth: 8, plotLength: 8 })).toBeNull();
  });
  it('never refuses a count of rooms that the house already has', () => {
    for (const storeys of [1, 2] as const)
      for (const bedrooms of [2, 3, 4, 5])
        for (const bathrooms of [1, 2, 3])
          for (const [plotWidth, plotLength] of [[20, 20], [20, 40], [25, 40]] as const)
            expect(wishedHouse(null, { plotWidth, plotLength, storeys, bedrooms, bathrooms }), `${plotWidth} × ${plotLength}, ${storeys}, ${bedrooms}, ${bathrooms}`).not.toBeNull();
  });
  it('makes a new house when the old one does not fit the plot that is named', async () => {
    const old = wishedHouse(null, { plotWidth: 40, plotLength: 40, rooms: [{ do: 'uy', w: 22 }] })!.input;
    const wide = { ...old, street: 'janub' as const };
    expect(wishedHouse(wide, { plotWidth: 15, plotLength: 20 })).toBeNull();
    const fresh = wishedHouse(wide, { plotWidth: 15, plotLength: 20, fresh: true })!;
    expect(fresh.input).toMatchObject({ plotWidth: 15, plotLength: 20, street: 'janub' });
    const { chat } = model({ call: ['uyni_ozgartir', { yer_eni: 15, yer_uzunligi: 20, hammom: 1 }] }, { say: 'Yangi uy tuzildi.' });
    const answer = await chat(asked('3 sotix yerga uy tuz', { house: wide }), facts);
    expect(answer.actions).toMatchObject([{ kind: 'uy', wish: { fresh: true, plotWidth: 15 } }]);
  });
});
