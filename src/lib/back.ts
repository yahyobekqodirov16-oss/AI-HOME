/** Where Telegram's back button leads. Every screen has one parent, whatever way it was opened. */
export function parentOf(pathname: string, search = ''): string {
  const step = Number(new URLSearchParams(search).get('step') ?? 1);
  if (step > 1) return `${pathname}?step=${step - 1}`;
  // A customer's catalog, opened from the request it came with.
  const lead = /^(\/admin\/leads)\/[^/]+\/project$/.exec(pathname);
  if (lead?.[1]) return lead[1];
  if (pathname === '/catalogs') return '/house';
  if (pathname === '/house/new') return '/start';
  if (pathname.startsWith('/room/')) return '/start/interior';
  const parts = pathname.split('/').filter(Boolean).slice(0, -1);
  if (parts.length === 1 && parts[0] === 'projects') return '/catalogs';
  return parts.length === 0 ? '/' : `/${parts.join('/')}`;
}
