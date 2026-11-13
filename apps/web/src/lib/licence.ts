"use client";

import { useSyncExternalStore } from "react";
import type { Licence } from "@wedom/shared";
import type { ApiProfile } from "@/lib/api-client";

/**
 * The company licence as /auth/me returned it. It lives outside DemoState: the demo area has no licence,
 * and the CRM only reads it (the licence is written in Samad's admin panel).
 */
export interface LicenceView extends Licence {
  seatsUsed: number;
}

interface Snapshot {
  licence: LicenceView | null;
}

let snapshot: Snapshot = { licence: null };
const listeners = new Set<() => void>();

export function setProfileLicence(profile: Pick<ApiProfile, "licence"> | null): void {
  snapshot = { licence: profile?.licence ?? null };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const empty: Snapshot = { licence: null };

export function useLicence(): Snapshot {
  return useSyncExternalStore(subscribe, () => snapshot, () => empty);
}
