import manifest from '../../public/demo-data/manifest.json';

/** Ids recorded for a detail route, for `generateStaticParams` in the static demo build only. */
export function demoParams(route: string): { id: string }[] {
  if (process.env.NEXT_PUBLIC_DEMO !== '1') return [];
  const ids = (manifest.routes as Record<string, string[]>)[route] ?? [];
  return ids.map((id) => ({ id }));
}
