/** One question to the AI chat: the daily limit, the facts of this customer and the answer. The app and the bot ask here. */
import { ApiError as GeminiError } from '@google/genai';
import type { ChatAnswer, ChatInput } from '../../shared/chat.js';
import { ORDER_STATUS_NAMES, type AppConfig } from '../../shared/domain.js';
import type { Database } from '../db/client.js';
import { ApiError } from '../errors.js';
import { cityData, listCities } from './catalog.js';
import type { ChatFacts } from './chat-tools.js';
import type { Chat } from './chat.js';
import { lastOrder } from './orders.js';
import { listProjects } from './projects.js';
import { takeQuota, usedToday } from './usage.js';

/** Sample cities are only for trying the app out, so they go away once a real one exists. */
export const customerCities = (cities: AppConfig['cities']) =>
  cities.some((x) => !x.isDemo) ? cities.filter((x) => !x.isDemo) : cities;
/** The city asked for, or the first one when it has no prices. */
export async function chatCity(db: Database, asked: string): Promise<string> {
  const cities = customerCities(await listCities(db));
  return (cities.find((x) => x.name === asked) ?? cities[0])?.name ?? '';
}

export type AnswerChat = (userId: number, asked: ChatInput, more?: Pick<ChatFacts, 'photos' | 'bot'>) => Promise<ChatAnswer>;

/** `chat` is null without a Gemini key: then there is nobody to answer. */
export function chatAnswers(db: Database, chat: Chat | null, limit: number): AnswerChat {
  return async (userId, asked, more = {}) => {
    if (!chat) throw new ApiError(503, 'ai_off', 'AI xizmati hozir ulanmagan.');
    if (!(await takeQuota(db, userId, 'chat', limit))) {
      throw new ApiError(429, 'daily_limit', `Bir kunda ${limit} ta savol berish mumkin. Ertaga davom eting yoki “Yordam so‘rash” orqali odamga yozing.`);
    }
    const city = await chatCity(db, asked.city);
    const [data, projects, order, used] = await Promise.all([cityData(db, city), listProjects(db, userId), lastOrder(db, userId), usedToday(db, userId, 'chat')]);
    try {
      const answer = await chat(asked, { ...more, data, city, projects, now: new Date(), order: order ? `${ORDER_STATUS_NAMES[order.status]}, ${order.drawn} / ${order.pictures} rasm chizilgan` : '' });
      return { ...answer, left: Math.max(0, limit - used) };
    } catch (error) {
      // Not the message: it can repeat what the customer wrote.
      console.error('AI chat failed:', error instanceof Error ? error.name : 'unknown', error instanceof GeminiError ? error.status : '');
      throw error instanceof GeminiError && error.status === 429
        ? new ApiError(503, 'ai_busy', 'AI’ning bugungi bepul limiti tugadi. Birozdan keyin yoki ertaga urinib ko‘ring.')
        : new ApiError(502, 'ai_failed', `AI javob bermadi${error instanceof GeminiError ? ` (kod ${error.status})` : ''}. Birozdan keyin qayta yuboring.`);
    }
  };
}
