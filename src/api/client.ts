import type { HouseInput } from '../../shared/house-maker.js';
import type {
  AdminData,
  AdminLimits,
  AdminOrder,
  Customer,
  CustomerPage,
  AdminStats,
  AiDesignInput,
  AppConfig,
  Lead,
  LeadInput,
  LeadStatus,
  Level,
  PriceImport,
  LabourRole,
  HomeData,
  CatalogOrder,
  HouseCatalogInput,
  MaterialsData,
  PhotoStage,
  Story,
  StoryInput,
  StoryStatus,
  Project,
  ProjectInput,
  SessionUser,
  ShopInput,
  WebLogin,
} from '../../shared/domain.js';
import type { ChatAnswer, ChatRequest } from '../../shared/chat.js';
import { keep, kept } from '../lib/web.js';

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

let token: string | null = null;

/** Set in a browser only: asks the customer to sign in and ends when that is done. In Telegram the session is there from the start. */
let askSignIn: (() => Promise<void>) | null = null;
export const signInWith = (ask: typeof askSignIn): void => void (askSignIn = ask);
const TOKEN = 'ai-home:kirish';
function keepToken(value: string | null): void {
  token = value;
  keep('localStorage', TOKEN, value);
}
/** What a guest has of their own: nothing yet, and that is no reason to ask for a sign-in. */
const own = <T>(path: string, nothing: T): Promise<T> => (askSignIn && !token ? Promise.resolve(nothing) : request<T>('GET', path));
const OPEN = /^\/(auth|config|home|materials|me)\b/;

async function request<T>(method: string, path: string, body?: unknown, file = false): Promise<T> {
  if (askSignIn && !token && !OPEN.test(path)) await askSignIn();
  const headers = new Headers();
  if (body !== undefined) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { method, headers, body: body === undefined ? null : JSON.stringify(body) });
  } catch {
    throw new ApiClientError(0, 'offline', 'Internet bilan aloqa yo‘q. Qayta urinib ko‘ring.');
  }
  if (res.status === 204) return undefined as T;
  if (res.ok && file) {
    return (await res.blob().catch(() => {
      throw new ApiClientError(0, 'offline', 'Fayl oxirigacha yuklanmadi. Qayta urinib ko‘ring.');
    })) as T;
  }
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    // The web session ran out: sign in and go on with the same thing.
    if (res.status === 401 && askSignIn && token) {
      keepToken(null);
      if (!OPEN.test(path)) return request<T>(method, path, body, file);
    }
    const err = (data as { error?: { code?: string; message?: string } } | null)?.error;
    throw new ApiClientError(res.status, err?.code ?? 'error', err?.message ?? 'Xatolik yuz berdi. Qayta urinib ko‘ring.');
  }
  return data as T;
}

export const api = {
  async signIn(initData: string): Promise<SessionUser> {
    const session = await request<{ token: string; user: SessionUser }>('POST', '/auth', { initData });
    token = session.token;
    return session.user;
  },
  /** Who signed in here before. Null for a guest. */
  async webUser(): Promise<SessionUser | null> {
    token = kept('localStorage', TOKEN);
    if (!token) return null;
    return request<SessionUser>('GET', '/me').catch((e: unknown) => {
      if (e instanceof ApiClientError && e.status === 401) return null;
      throw e;
    });
  },
  startWebLogin: () => request<WebLogin>('POST', '/auth/web'),
  /** Null while the bot has no answer yet. */
  async checkWebLogin({ id, secret }: WebLogin): Promise<SessionUser | null> {
    const answer = await request<{ waiting: true } | { token: string; user: SessionUser }>('POST', '/auth/web/check', { id, secret });
    if ('waiting' in answer) return null;
    keepToken(answer.token);
    return answer.user;
  },
  signOut: () => keepToken(null),
  signInNow: () => askSignIn?.() ?? Promise.resolve(),
  config: () => request<AppConfig>('GET', '/config'),
  projects: () => own<Project[]>('/projects', []),
  project: (id: string) => request<Project>('GET', `/projects/${id}`),
  createProject: (input: ProjectInput) => request<Project>('POST', '/projects', input),
  updateProject: (id: string, input: ProjectInput) => request<Project>('PUT', `/projects/${id}`, input),
  setLevel: (id: string, level: Level) => request<void>('PUT', `/projects/${id}/level`, { level }),
  choosePhotoProject: (id: string) => request<void>('POST', `/projects/${id}/photo-target`),
  deleteProject: (id: string) => request<void>('DELETE', `/projects/${id}`),
  sendPdf: (id: string, picture?: string) => request<void>('POST', `/projects/${id}/pdf`, { picture }),
  sendDrawings: (house: HouseCatalogInput) => request<void>('POST', '/houses/pdf', house),
  orderCatalog: (house: HouseCatalogInput) => request<CatalogOrder>('POST', '/houses/orders', house),
  drawingsFile: (house: HouseCatalogInput) => request<Blob>('POST', '/houses/drawings', house, true),
  orderFile: (id: string) => request<Blob>('GET', `/houses/orders/${id}/file`, undefined, true),
  projectFile: (id: string) => request<Blob>('GET', `/projects/${id}/file`, undefined, true),
  orders: () => own<CatalogOrder[]>('/houses/orders', []),
  lastOrder: () => own<CatalogOrder | null>('/houses/orders/last', null),
  cancelOrder: (id: string) => request<void>('DELETE', `/houses/orders/${id}`),
  home: () => request<HomeData>('GET', '/home'),
  materials: (city: string) => request<MaterialsData>('GET', `/materials?city=${encodeURIComponent(city)}`),
  design: (input: AiDesignInput) => request<Project>('POST', '/design', input),
  chat: (asked: ChatRequest) => request<ChatAnswer>('POST', '/chat', asked),
  botHouse: () => request<{ house: HouseInput | null }>('GET', '/bot/house'),
  askHelp: (lead: LeadInput) => request<void>('POST', '/lead', lead),
  myStories: () => own<Story[]>('/stories/mine', []),
  addStory: (story: StoryInput) => request<{ id: string }>('POST', '/stories', story),
  addStoryPhoto: (id: string, stage: PhotoStage, photo: string) =>
    request<void>('POST', `/stories/${id}/photos`, { stage, photo }),
  chooseVideoStory: (id: string) => request<void>('POST', `/stories/${id}/video-target`),
  deleteStory: (id: string) => request<void>('DELETE', `/stories/${id}`),
  deleteStoryFile: (id: string, file: string) => request<void>('DELETE', `/stories/${id}/media/${file}`),
  adminStories: () => request<Story[]>('GET', '/admin/stories'),
  setStoryStatus: (id: string, status: StoryStatus) => request<void>('PUT', `/admin/stories/${id}`, { status }),
  leadProject: (id: string) => request<Project>('GET', `/admin/leads/${id}/project`),
  sendLead: (id: string, lead: LeadInput) => request<void>('POST', `/projects/${id}/lead`, lead),
  adminStats: () => request<AdminStats>('GET', '/admin/stats'),
  adminOrders: (status: 'ochiq' | 'yuborildi' | 'xato') => request<AdminOrder[]>('GET', `/admin/orders?status=${status}`),
  repeatOrder: (id: string) => request<void>('POST', `/admin/orders/${id}/repeat`),
  adminCustomers: (q: string, skip = 0) => request<{ list: Customer[]; more: boolean }>('GET', `/admin/customers?q=${encodeURIComponent(q)}&skip=${skip}`),
  adminCustomer: (id: string) => request<CustomerPage>('GET', `/admin/customers/${id}`),
  adminLimits: () => request<AdminLimits>('GET', '/admin/limits'),
  adminLeads: () => request<Lead[]>('GET', '/admin/leads'),
  setLeadStatus: (id: string, status: LeadStatus) => request<void>('PUT', `/admin/leads/${id}`, { status }),
  importPrices: (data: PriceImport) => request<{ saved: number }>('POST', '/admin/prices/import', data),
  adminData: () => request<AdminData>('GET', '/admin/data'),
  addShop: (shop: ShopInput) => request<void>('POST', '/admin/shops', shop),
  updateShop: (id: string, shop: ShopInput) => request<void>('PUT', `/admin/shops/${id}`, shop),
  setPrice: (materialId: string, shopId: string, price: number | null) =>
    request<void>('PUT', '/admin/prices', { materialId, shopId, price }),
  setLabour: (id: LabourRole, min: number, max: number) => request<void>('PUT', `/admin/labour/${id}`, { min, max }),
};

export const errorText = (error: unknown): string =>
  error instanceof ApiClientError ? error.message : 'Xatolik yuz berdi. Qayta urinib ko‘ring.';
