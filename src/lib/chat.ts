import { useSyncExternalStore } from 'react';
import { CHAT_MEMORY, PDF_NAMES, bathProject, wishText, wishedHouse, type ChatAction } from '../../shared/chat.js';
import { sizeText } from '../../shared/drawing.js';
import { bedroomCount } from '../../shared/house-maker.js';
import { ApiClientError, api, errorText } from '../api/client.js';
import { changeHouse, draftWith, readHouse, savedHouse } from './house.js';
import { savedParts } from './projects.js';
import { keep, kept } from './web.js';

/** Talks are kept on this phone only. They live outside of the screen: an answer still arrives while something else is open. */
export interface ChatEntry {
  id: number;
  from: 'men' | 'ai';
  text: string;
  photo?: boolean;
  actions?: ChatAction[];
  /** What was done for this answer. */
  steps?: string[];
}
interface Talk {
  id: number;
  entries: ChatEntry[];
}
/** `ozi`: what was asked for is done at once. `soraydi`: every change waits for a tap. */
export type ChatMode = 'ozi' | 'soraydi';
interface ChatState {
  id: number;
  entries: ChatEntry[];
  /** Talks before this one, the newest first. */
  older: Talk[];
  mode: ChatMode;
  busy: boolean;
  /** Why the last question has no answer; it can be sent again. */
  error: string | null;
  left: number | null;
}
const KEY = 'ai-home:chat';
const OLDER = 'ai-home:chatlar';
const MODE = 'ai-home:chat-tartib';
const KEPT = 40;
const TALKS = 15;

function whole(saved: unknown): ChatEntry[] {
  if (!Array.isArray(saved)) return [];
  const list = (saved as ChatEntry[]).filter((e) => e && typeof e.id === 'number' && typeof e.text === 'string' && (e.from === 'men' || e.from === 'ai'));
  // The app was closed before the answer came.
  while (list.at(-1)?.from === 'men') list.pop();
  return list;
}
function read<T>(key: string, nothing: T, use: (saved: unknown) => T): T {
  try {
    return use(JSON.parse(kept('localStorage', key) ?? 'null'));
  } catch {
    return nothing;
  }
}
const readOlder = (saved: unknown): Talk[] =>
  Array.isArray(saved) ? (saved as Talk[]).filter((t) => t && typeof t.id === 'number').map((t) => ({ id: t.id, entries: whole(t.entries) })).filter((t) => t.entries.length > 0) : [];

const first = read(KEY, [] as ChatEntry[], whole);
let state: ChatState = {
  id: first[0]?.id ?? Date.now(),
  entries: first,
  older: read(OLDER, [] as Talk[], readOlder),
  mode: kept('localStorage', MODE) === 'soraydi' ? 'soraydi' : 'ozi',
  busy: false,
  error: null,
  left: null,
};
/** Grows when another talk is opened, so that an answer to the old one is not written into it. */
let talk = 0;
let photoOfLast: string | null = null;
const listeners = new Set<() => void>();
function set(part: Partial<ChatState>): void {
  state = { ...state, ...part };
  if (part.entries) keep('localStorage', KEY, part.entries.length ? JSON.stringify(part.entries) : null);
  if (part.older) keep('localStorage', OLDER, part.older.length ? JSON.stringify(part.older) : null);
  listeners.forEach((f) => f());
}
export const useChat = (): ChatState =>
  useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => listeners.delete(f);
    },
    () => state,
  );

export const titleOf = (entries: ChatEntry[]): string => (entries.find((e) => e.from === 'men') ?? entries[0])?.text.slice(0, 60) ?? '';
/** The open talk goes to the list; one without an answer is not worth keeping. */
function putAway(): Talk[] {
  const entries = whole(state.entries);
  return entries.length ? [{ id: state.id, entries }, ...state.older.filter((t) => t.id !== state.id)].slice(0, TALKS) : state.older;
}
export function newTalk(): void {
  talk++;
  photoOfLast = null;
  set({ id: Date.now(), older: putAway(), entries: [], busy: false, error: null });
}
export function openTalk(id: number): void {
  const wanted = state.older.find((t) => t.id === id);
  if (!wanted) return;
  talk++;
  photoOfLast = null;
  set({ id, entries: wanted.entries, older: putAway().filter((t) => t.id !== id), busy: false, error: null });
}
/** Only the open talk. */
export function clearChat(): void {
  talk++;
  photoOfLast = null;
  set({ id: Date.now(), entries: [], busy: false, error: null });
}
export function clearAllTalks(): void {
  clearChat();
  set({ older: [] });
}
export function setMode(mode: ChatMode): void {
  keep('localStorage', MODE, mode);
  set({ mode });
}

export function ask(text: string, photo: string | null, city: string, place: string): void {
  if (state.busy) return;
  // A question that got no answer makes room for the new one.
  const before = state.error ? state.entries.slice(0, -1) : state.entries;
  photoOfLast = photo;
  set({ entries: [...before, { id: Date.now(), from: 'men' as const, text, ...(photo && { photo: true }) }].slice(-KEPT) });
  void send(city, place);
}
/** A card the customer asked for with a tap: it needs no AI and takes no question of the day. */
export function show(question: string | null, text: string, actions: ChatAction[], steps?: string[]): void {
  if (state.busy) return;
  const before = state.error ? state.entries.slice(0, -1) : state.entries;
  const id = Date.now();
  set({
    error: null,
    entries: [...before, ...(question ? [{ id, from: 'men' as const, text: question }] : []), { id, from: 'ai' as const, text, actions, ...(steps && { steps }) }].slice(-KEPT),
  });
}
export function askAgain(city: string, place: string): void {
  if (!state.busy && state.error) void send(city, place);
}

/** What came of a piece of work: words for the list of steps, and what there is to see now. */
interface Done {
  step: string;
  see: ChatAction;
}
/** Carries out what the AI or the customer has chosen. Fails with words for the customer. */
export async function doWork(action: Exclude<ChatAction, { kind: 'och' }>, city: string): Promise<Done> {
  if (action.kind === 'uy') {
    const draft = savedHouse();
    const now = draft.done ? readHouse(draft) : null;
    const house = wishedHouse(now?.success ? now.data : null, action.wish);
    // The house may have been changed since the answer.
    if (!house) throw new ApiClientError(0, 'not_possible', 'Uyingiz keyin o‘zgargan, bu endi sig‘maydi. Qayta so‘rab ko‘ring.');
    changeHouse(draftWith(draft, house, action.goal));
    const keys = Object.keys(action.wish);
    const to = action.goal === 'hovli' ? '/house/plot' : action.goal === 'tashqi' || (keys.length === 1 && keys[0] === 'front') ? '/house/front' : '/house/plan';
    return {
      step: draft.done ? `Uyni o‘zgartirdim: ${wishText(action.wish)}` : `Uyni tuzdim: ${sizeText(house.outerW, house.outerD)}, ${house.input.storeys} qavat, ${bedroomCount(house.input)} yotoqxona`,
      see: { kind: 'och', name: 'Uyim', to },
    };
  }
  if (action.kind === 'hammom') {
    const project = await api.createProject(bathProject(city, action.bath));
    return { step: 'Hammom katalogini tuzdim', see: { kind: 'och', name: 'Hammom katalogi', to: `/projects/${project.id}` } };
  }
  if (action.what === 'chizma') return { step: 'PDF chizmalarni tayyorladim', see: { kind: 'och', name: action.name, to: `/pdf/${action.part}` } };
  const draft = savedHouse();
  const house = draft.done ? readHouse(draft) : null;
  if (!house?.success) throw new ApiClientError(0, 'not_possible', 'Avval uyni tuzing.');
  await api.orderCatalog({ house: house.data, part: action.part });
  return { step: `Rasmli katalog buyurtma qilindi: ${PDF_NAMES[action.part]}`, see: { kind: 'och', name: 'Katalog buyurtmasi', to: '/house/catalog' } };
}

async function send(city: string, place: string): Promise<void> {
  const mine = talk;
  set({ busy: true, error: null });
  try {
    const draft = savedHouse();
    const house = draft.done ? readHouse(draft) : null;
    const auto = state.mode === 'ozi';
    const answer = await api.chat({
      messages: state.entries.slice(-CHAT_MEMORY).map(({ from, text }) => ({ from, text })),
      city,
      place,
      house: house?.success ? house.data : null,
      parts: savedParts().map(({ to, name }) => ({ to, name })),
      photo: photoOfLast,
      auto,
      consent: true,
    });
    if (mine !== talk) return;
    const steps = [...(answer.steps ?? [])];
    const actions: ChatAction[] = [];
    let text = answer.text;
    for (const action of answer.actions) {
      // A bathroom catalog is saved on the server, so it is made only with a tap.
      if (!auto || action.kind === 'och' || action.kind === 'hammom') actions.push(action);
      else
        try {
          const { step, see } = await doWork(action, city);
          steps.push(step);
          actions.push(see);
        } catch (error) {
          // The answer speaks of it as done, so this stands right under it.
          text += `\n\nBu bajarilmadi: ${errorText(error)}`;
          actions.push(action.kind === 'pdf' ? { kind: 'och', name: 'Katalog buyurtmasi', to: '/house/catalog' } : action);
        }
    }
    if (mine !== talk) return;
    photoOfLast = null;
    set({
      busy: false,
      left: answer.left,
      entries: [...state.entries, { id: Date.now(), from: 'ai' as const, text, actions: onePlace(actions), ...(steps.length > 0 && { steps }) }].slice(-KEPT),
    });
  } catch (error) {
    if (mine === talk) set({ busy: false, error: errorText(error) });
  }
}
/** The house is one card with all its sides, so it is not offered twice. */
function onePlace(actions: ChatAction[]): ChatAction[] {
  const isHouse = (a: ChatAction) => a.kind === 'och' && /^\/house(\/(plan|front|plot|design))?$/.test(a.to);
  const house = actions.find(isHouse);
  return actions.filter((a) => !isHouse(a) || a === house);
}
