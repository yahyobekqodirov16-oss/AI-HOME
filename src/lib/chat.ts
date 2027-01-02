import { useSyncExternalStore } from 'react';
import { CHAT_MEMORY, type ChatAction } from '../../shared/chat.js';
import { api, errorText } from '../api/client.js';
import { readHouse, savedHouse } from './house.js';
import { savedParts } from './projects.js';
import { keep, kept } from './web.js';

/** The talk is kept on this phone only. It lives outside of the screen: an answer still arrives while another section is open. */
export interface ChatEntry {
  id: number;
  from: 'men' | 'ai';
  text: string;
  photo?: boolean;
  actions?: ChatAction[];
}
interface ChatState {
  entries: ChatEntry[];
  busy: boolean;
  /** Why the last question has no answer; it can be sent again. */
  error: string | null;
  left: number | null;
}
const KEY = 'ai-home:chat';
const KEPT = 40;

function read(): ChatEntry[] {
  try {
    const saved: unknown = JSON.parse(kept('localStorage', KEY) ?? '[]');
    if (!Array.isArray(saved)) return [];
    const list = (saved as ChatEntry[]).filter((e) => e && typeof e.id === 'number' && typeof e.text === 'string' && (e.from === 'men' || e.from === 'ai'));
    // The app was closed before the answer came.
    while (list.at(-1)?.from === 'men') list.pop();
    return list;
  } catch {
    return [];
  }
}
let state: ChatState = { entries: read(), busy: false, error: null, left: null };
/** Grows when the talk is cleared, so that an answer to the old one is thrown away. */
let talk = 0;
let photoOfLast: string | null = null;
const listeners = new Set<() => void>();
function set(part: Partial<ChatState>): void {
  state = { ...state, ...part };
  if (part.entries) keep('localStorage', KEY, part.entries.length ? JSON.stringify(part.entries) : null);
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

export function clearChat(): void {
  talk++;
  photoOfLast = null;
  set({ entries: [], busy: false, error: null });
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
export function show(question: string | null, text: string, actions: ChatAction[]): void {
  if (state.busy) return;
  const before = state.error ? state.entries.slice(0, -1) : state.entries;
  const id = Date.now();
  set({
    error: null,
    entries: [...before, ...(question ? [{ id, from: 'men' as const, text: question }] : []), { id, from: 'ai' as const, text, actions }].slice(-KEPT),
  });
}
export function askAgain(city: string, place: string): void {
  if (!state.busy && state.error) void send(city, place);
}

async function send(city: string, place: string): Promise<void> {
  const mine = talk;
  set({ busy: true, error: null });
  try {
    const draft = savedHouse();
    const house = draft.done ? readHouse(draft) : null;
    const answer = await api.chat({
      messages: state.entries.slice(-CHAT_MEMORY).map(({ from, text }) => ({ from, text })),
      city,
      place,
      house: house?.success ? house.data : null,
      parts: savedParts().map(({ to, name }) => ({ to, name })),
      photo: photoOfLast,
      consent: true,
    });
    if (mine !== talk) return;
    photoOfLast = null;
    set({ busy: false, left: answer.left, entries: [...state.entries, { id: Date.now(), from: 'ai' as const, text: answer.text, actions: answer.actions }].slice(-KEPT) });
  } catch (error) {
    if (mine === talk) set({ busy: false, error: errorText(error) });
  }
}
