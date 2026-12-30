const pathOf = (address: string) => address.split('?')[0] ?? '';
const sectionOf = (address: string) => pathOf(address).split('/')[1] ?? '';

/** Parents that the address itself does not show. */
const PARENTS: Record<string, string> = {
  '/house/new': '/start',
  '/room': '/start/interior',
  '/building': '/start/building',
  '/catalogs': '/start/interior',
  '/new': '/catalogs',
  '/ai': '/catalogs',
  '/tools/styles': '/catalogs',
  '/projects': '/catalogs',
};

/** Where Telegram's back button leads inside a section: every screen has one parent. */
export function parentOf(pathname: string, search = ''): string {
  const query = new URLSearchParams(search);
  const step = Number(query.get('step') ?? 1);
  if (step > 1) return `${pathname}?step=${step - 1}`;
  if (pathname === '/start' && query.has('goal')) return '/start';
  // A customer's catalog, opened from the request it came with.
  const lead = /^(\/admin\/leads)\/[^/]+\/project$/.exec(pathname);
  if (lead?.[1]) return lead[1];
  const parent = `/${pathname.split('/').filter(Boolean).slice(0, -1).join('/')}`;
  return PARENTS[pathname] ?? PARENTS[parent] ?? parent;
}

/** Remembers from where another section was opened, so that back returns there and not to that section's own first screen. */
export class Trail {
  private from = new Map<string, string>();

  /** A new screen was opened with a tap. */
  opened(before: string, now: string): void {
    const [a, b] = [pathOf(before), pathOf(now)];
    if (a === b) return;
    // The way back, taken with a button of the page.
    if (pathOf(this.from.get(a) ?? '') === b) this.from.delete(a);
    else if (sectionOf(a) !== sectionOf(b) && parentOf(b) !== a) this.from.set(b, before);
    else this.from.delete(b);
  }
  /** One of the four main screens was chosen below: a fresh start. */
  restart(): void {
    this.from.clear();
  }
  cameFrom(pathname: string): string | undefined {
    return this.from.get(pathname);
  }
  /** Where back leads now. */
  back(pathname: string, search: string): string {
    const step = parentOf(pathname, search);
    // Between the questions of one screen first.
    if (pathOf(step) === pathname) return step;
    const from = this.from.get(pathname);
    this.from.delete(pathname);
    return from ?? step;
  }
}
