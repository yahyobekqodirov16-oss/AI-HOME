declare module 'virtual:catalog-assets' {
  const urls: Record<string, string>;
  export default urls;
}
declare module '$app/types' {
  export type AssetPath = string;
}
