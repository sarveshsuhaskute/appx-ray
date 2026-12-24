import { LruCacheApp } from "./external/lruCache.ts";
import { CartApp } from "./internal/cart.ts";
import { seal, type InspectableApp } from "./internal/inspectable.ts";
import { OtpApp } from "./internal/otp.ts";
import { VendingApp } from "./internal/vending.ts";
import type { AppInfo, AppVersion, BlackBoxApp } from "./types.ts";

export type { AppInfo, AppVersion, BlackBoxApp } from "./types.ts";

interface Entry extends AppInfo {
  readonly build: (version: AppVersion) => InspectableApp;
}

const ENTRIES: readonly Entry[] = [
  {
    id: "otp",
    name: "OTP login",
    description: "Log in with a one-time password. Three wrong codes lock the account.",
    build: (version) => new OtpApp(version),
  },
  {
    id: "vending",
    name: "Vending machine",
    description: "Insert coins, buy the last can for 10, or ask for a refund.",
    build: (version) => new VendingApp(version),
  },
  {
    id: "cart",
    name: "Shopping cart",
    description: "Add an item, apply a coupon, check out and pay.",
    build: (version) => new CartApp(version),
  },
  {
    id: "lru-cache",
    name: "lru-cache (npm)",
    description:
      "A published npm package by Isaac Z. Schlueter, not written for this project. " +
      "It stores values under keys. Here it has room for two.",
    releases: { correct: "7.2.3", buggy: "7.1.3" },
    build: (version) => new LruCacheApp(version),
  },
];

export const APPS: readonly AppInfo[] = ENTRIES.map(({ build: _, ...info }) => info);

/** Create a fresh app. The result exposes nothing but the public interface. */
export function createApp(id: string, version: AppVersion): BlackBoxApp {
  const entry = ENTRIES.find((candidate) => candidate.id === id);
  if (!entry) throw new Error(`Unknown app: ${id}`);
  return seal(entry.build(version));
}
