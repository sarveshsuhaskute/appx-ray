import type { AppVersion } from "../types.ts";
import { unknownAction, type InspectableApp } from "./inspectable.ts";

const ACTIONS = ["coin5", "coin10", "buy", "refund"] as const;
const PRICE = 10;
const INITIAL_CANS = 1;

/**
 * Vending machine that sells cans for 10 and starts with one can in stock.
 * It never holds more than the price, so an extra coin is rejected.
 * Buggy version: "refund" pays the money out but keeps the balance.
 */
export class VendingApp implements InspectableApp {
  readonly actions = ACTIONS;
  readonly #version: AppVersion;
  #balance = 0;
  #cans = INITIAL_CANS;

  constructor(version: AppVersion) {
    this.#version = version;
  }

  reset(): void {
    this.#balance = 0;
    this.#cans = INITIAL_CANS;
  }

  perform(action: string): string {
    switch (action) {
      case "coin5":
        return this.#insert(5);
      case "coin10":
        return this.#insert(10);
      case "buy":
        if (this.#balance < PRICE) return "not enough money";
        if (this.#cans === 0) return "sold out";
        this.#balance -= PRICE;
        this.#cans -= 1;
        return "can dispensed";
      case "refund": {
        if (this.#balance === 0) return "nothing to refund";
        const amount = this.#balance;
        if (this.#version === "correct") this.#balance = 0;
        return `refunded ${amount}`;
      }
      default:
        return unknownAction(action);
    }
  }

  #insert(value: number): string {
    if (this.#balance + value > PRICE) return "coin rejected";
    this.#balance += value;
    return `balance ${this.#balance}`;
  }

  peekState(): string {
    return `Balance${this.#balance}-${this.#cans === 0 ? "Empty" : "Stocked"}`;
  }
}
