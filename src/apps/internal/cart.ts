import type { AppVersion } from "../types.ts";
import { unknownAction, type InspectableApp } from "./inspectable.ts";

const ACTIONS = ["add", "remove", "coupon", "checkout", "pay"] as const;

/**
 * Shopping cart that holds one item, with an optional coupon.
 * Buggy version: removing the item leaves the coupon attached to the empty cart.
 */
export class CartApp implements InspectableApp {
  readonly actions = ACTIONS;
  readonly #version: AppVersion;
  #stage: "empty" | "filled" | "checkout" | "paid" = "empty";
  #hasCoupon = false;

  constructor(version: AppVersion) {
    this.#version = version;
  }

  reset(): void {
    this.#stage = "empty";
    this.#hasCoupon = false;
  }

  perform(action: string): string {
    if (!(ACTIONS as readonly string[]).includes(action)) unknownAction(action);

    switch (this.#stage) {
      case "empty":
        if (action === "add") {
          this.#stage = "filled";
          return "item added";
        }
        return action === "pay" ? "nothing to pay" : "cart empty";

      case "filled":
        if (action === "add") return "cart full";
        if (action === "remove") {
          this.#stage = "empty";
          if (this.#version === "correct") this.#hasCoupon = false;
          return "item removed";
        }
        if (action === "coupon") {
          if (this.#hasCoupon) return "coupon already used";
          this.#hasCoupon = true;
          return "coupon applied";
        }
        if (action === "checkout") {
          this.#stage = "checkout";
          return "checkout started";
        }
        return "checkout first";

      case "checkout": {
        if (action !== "pay") return "error";
        const total = this.#hasCoupon ? 90 : 100;
        this.#stage = "paid";
        this.#hasCoupon = false;
        return `paid ${total}`;
      }

      case "paid":
        if (action === "add") {
          this.#stage = "filled";
          return "item added";
        }
        return action === "pay" ? "already paid" : "cart empty";
    }
  }

  peekState(): string {
    const names = { empty: "Empty", filled: "Cart", checkout: "Checkout", paid: "Paid" };
    return names[this.#stage] + (this.#hasCoupon ? "+Coupon" : "");
  }
}
