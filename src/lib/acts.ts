import { getCollection, type CollectionEntry } from "astro:content";

export type ActEntry = CollectionEntry<"acts">;

export async function getActsForYear(year: number): Promise<ActEntry[]> {
  return getCollection("acts", ({ data }) => data.year === year);
}

export async function resolveActs(
  year: number,
  ids: string[],
): Promise<ActEntry[]> {
  const all = await getActsForYear(year);
  const byId = new Map(all.map((a) => [a.data.id, a]));
  const resolved: ActEntry[] = [];
  for (const id of ids) {
    const act = byId.get(id);
    if (!act) {
      throw new Error(`Acte introuvable: ${id} (année ${year})`);
    }
    resolved.push(act);
  }
  return resolved;
}

export function youtubeEmbedUrl(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.hostname.includes("youtu.be")) {
      return `https://www.youtube-nocookie.com/embed/${u.pathname.slice(1)}`;
    }
    const v = u.searchParams.get("v");
    if (v) return `https://www.youtube-nocookie.com/embed/${v}`;
  } catch {
    /* ignore */
  }
  return null;
}

export function formatDescription(text: string | undefined): string[] {
  if (!text) return [];
  return text
    .replace(/\r\n/g, "\n")
    .split(/\n\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
}