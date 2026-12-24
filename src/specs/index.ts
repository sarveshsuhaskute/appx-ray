import type { MealyMachine } from "../core/mealy.ts";
import { cartSpec } from "./cart.ts";
import { lruCacheSpec } from "./lruCache.ts";
import { otpSpec } from "./otp.ts";
import { vendingSpec } from "./vending.ts";

const SPECS: Readonly<Record<string, MealyMachine>> = {
  otp: otpSpec,
  vending: vendingSpec,
  cart: cartSpec,
  "lru-cache": lruCacheSpec,
};

/** The handwritten specification of an app. */
export function specOf(appId: string): MealyMachine {
  const spec = Object.hasOwn(SPECS, appId) ? SPECS[appId] : undefined;
  if (!spec) throw new Error(`No specification for app: ${appId}`);
  return spec;
}
