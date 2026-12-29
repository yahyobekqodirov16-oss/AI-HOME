/** Added for AI HOME: light or dark comes from the Mini App around the editor, and changes together with it. */
function outer(): HTMLElement | null {
  try {
    return window.parent === window ? null : window.parent.document.documentElement;
  } catch {
    return null;
  }
}
export const isDark = (): boolean => document.documentElement.dataset.theme === 'dark';

export function followTheme(): void {
  const source = outer();
  const apply = (): void => {
    const theme = source?.dataset.theme === 'dark' ? 'dark' : 'light';
    if (document.documentElement.dataset.theme === theme) return;
    document.documentElement.dataset.theme = theme;
    window.dispatchEvent(new Event('floorplan:theme-changed'));
  };
  apply();
  if (source) new MutationObserver(apply).observe(source, { attributeFilter: ['data-theme'] });
}
