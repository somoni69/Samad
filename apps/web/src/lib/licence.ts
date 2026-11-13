"use client";

import { useSyncExternalStore } from "react";
import type { Licence } from "@wedom/shared";
import type { ApiProfile } from "@/lib/api-client";

/**
 * The company licence and the Samad-staff flag, as /auth/me returned them. They live outside DemoState: the demo area
 * has no licence, and the CRM only reads them (the licence is written in the admin panel).
 */
export interface LicenceView extends Licence {
  seatsUsed: number;
}

interface Snapshot {
  licence: LicenceView | null;
  platformAdmin: boolean;
}

let snapshot: Snapshot = { licence: null, platformAdmin: false };
const listeners = new Set<() => void>();

export function setProfileLicence(profile: Pick<ApiProfile, "licence" | "platformAdmin"> | null): void {
  snapshot = { licence: profile?.licence ?? null, platformAdmin: Boolean(profile?.platformAdmin) };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const empty: Snapshot = { licence: null, platformAdmin: false };

export function useLicence(): Snapshot {
  return useSyncExternalStore(subscribe, () => snapshot, () => empty);
}
