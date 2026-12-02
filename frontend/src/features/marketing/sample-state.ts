import { createSampleState, type AppState } from "@wedom/shared";

let sample: AppState | null = null;

/**
 * The website illustrations draw from a fixed sample company built in the browser. It is never the CRM's data
 * and never reaches the API: the same numbers for every visitor, signed in or not.
 */
export function useSampleState(): AppState {
  sample ??= createSampleState();
  return sample;
}
