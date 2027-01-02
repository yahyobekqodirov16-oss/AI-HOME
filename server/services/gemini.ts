/** Several Gemini keys in one row: when the limit of one is used up, the next one answers. */
import { ApiError, GoogleGenAI } from '@google/genai';

export type AskGemini = <T>(ask: (ai: GoogleGenAI) => Promise<T>) => Promise<T>;

/** The limit of this key is used up, or Google does not accept the key. Anything else would fail with every key. */
export function isKeyProblem(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false;
  return [401, 403, 429].includes(error.status) || (error.status === 400 && /api[ _]key/i.test(error.message));
}

/** Google is overloaded now and then and answers a moment later, so its own failures (5xx) get one more try. */
export async function steady<T>(ask: () => Promise<T>, wait = 800): Promise<T> {
  try {
    return await ask();
  } catch (error) {
    if (!(error instanceof ApiError) || error.status < 500) throw error;
    await new Promise((done) => setTimeout(done, wait));
    return ask();
  }
}

/**
 * Starts with the key that answered last, so a used up key does not slow down every request.
 * After the last key it comes round to the first one: its limit may be open again by then.
 */
export function geminiKeys(keys: string[], connect = (apiKey: string) => new GoogleGenAI({ apiKey })): AskGemini {
  const clients = keys.map(connect);
  let current = 0;
  return async (ask) => {
    const start = current;
    let problem: unknown = new Error('No Gemini key');
    for (let step = 0; step < clients.length; step++) {
      const index = (start + step) % clients.length;
      try {
        const result = await ask(clients[index]!);
        current = index;
        return result;
      } catch (error) {
        if (!isKeyProblem(error)) throw error;
        problem = error;
        // The place in the list, never the key itself.
        console.warn(`Gemini key ${index + 1} of ${clients.length} did not work: ${(error as ApiError).status}`);
      }
    }
    throw problem;
  };
}
