"use client";

import { apiGet } from "@/lib/api-client";

export interface SearchItem {
  id: string;
  /** Shown in the palette and used as the term the target screen filters by, unless `filter` says otherwise. */
  title: string;
  subtitle: string;
  /** What to filter by: an empty string means the hit opens the section as it is, without a filter. */
  filter?: string;
  /** Id of a row the target screen opens as a card; the palette adds it to the link as `card=`. */
  openId?: string;
  /** ЖК and блок a screen must show before the term means anything (the chessboard). */
  scope?: { projectId: string; blockId?: string };
}

export interface SearchGroup {
  /** Module key of the section the hit belongs to; the palette only lists groups it can navigate to. */
  module: string;
  label: string;
  items: SearchItem[];
  /** The section holds more matches than the six shown; an API that predates the flag simply omits it. */
  truncated?: boolean;
}

/** One term across the tenant's records; the API answers only for sections this role may view. */
export async function apiSearch(term: string): Promise<SearchGroup[]> {
  const data = await apiGet<{ term: string; groups: SearchGroup[] }>(`/search?q=${encodeURIComponent(term)}`);
  return data.groups ?? [];
}
