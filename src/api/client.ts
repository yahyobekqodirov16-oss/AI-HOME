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
} from '../../shared/domain.js';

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

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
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
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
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
  config: () => request<AppConfig>('GET', '/config'),
  projects: () => request<Project[]>('GET', '/projects'),
  project: (id: string) => request<Project>('GET', `/projects/${id}`),
  createProject: (input: ProjectInput) => request<Project>('POST', '/projects', input),
  updateProject: (id: string, input: ProjectInput) => request<Project>('PUT', `/projects/${id}`, input),
  setLevel: (id: string, level: Level) => request<void>('PUT', `/projects/${id}/level`, { level }),
  choosePhotoProject: (id: string) => request<void>('POST', `/projects/${id}/photo-target`),
  deleteProject: (id: string) => request<void>('DELETE', `/projects/${id}`),
  sendPdf: (id: string, picture?: string) => request<void>('POST', `/projects/${id}/pdf`, { picture }),
  sendDrawings: (house: HouseCatalogInput) => request<void>('POST', '/houses/pdf', house),
  orderCatalog: (house: HouseCatalogInput) => request<CatalogOrder>('POST', '/houses/orders', house),
  lastOrder: () => request<CatalogOrder | null>('GET', '/houses/orders/last'),
  cancelOrder: (id: string) => request<void>('DELETE', `/houses/orders/${id}`),
  home: () => request<HomeData>('GET', '/home'),
  materials: (city: string) => request<MaterialsData>('GET', `/materials?city=${encodeURIComponent(city)}`),
  design: (input: AiDesignInput) => request<Project>('POST', '/design', input),
  askHelp: (lead: LeadInput) => request<void>('POST', '/lead', lead),
  myStories: () => request<Story[]>('GET', '/stories/mine'),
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
