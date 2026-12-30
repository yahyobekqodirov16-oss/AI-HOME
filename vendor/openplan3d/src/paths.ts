/** Stands in for SvelteKit's `$app/paths`: this copy is built with Vite alone. */
export const base = import.meta.env.BASE_URL.replace(/\/$/, '');
export const asset = (path: string) => `${base}/${path.replace(/^\//, '')}`;
export const resolve = asset;
