/** Where Telegram's back button leads. Every screen has one parent, whatever way it was opened. */
export function parentOf(pathname: string, search = ''): string {
  const step = Number(new URLSearchParams(search).get('step') ?? 1);
  if (step > 1) return `${pathname}?step=${step - 1}`;
  const parts = pathname.split('/').filter(Boolean).slice(0, -1);
  // There is no list screen at /projects: the list is on the home screen.
  return parts.length === 0 || (parts.length === 1 && parts[0] === 'projects') ? '/' : `/${parts.join('/')}`;
}
