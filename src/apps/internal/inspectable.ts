import type { BlackBoxApp } from "../types.ts";

/**
 * What an app looks like from the inside. `peekState` exists so that tests can
 * discover the real machine and compare it with the learned one. It is removed
 * by `seal`, so nothing outside src/apps/internal and tests/ ever sees it.
 */
export interface InspectableApp extends BlackBoxApp {
  peekState(): string;
}

/** Wrap an app so that only the three public members can be reached. */
export function seal(app: InspectableApp): BlackBoxApp {
  return Object.freeze({
    actions: Object.freeze([...app.actions]),
    reset: () => app.reset(),
    perform: (action: string) => app.perform(action),
  });
}

export function unknownAction(action: string): never {
  throw new Error(`Unknown action: ${action}`);
}
