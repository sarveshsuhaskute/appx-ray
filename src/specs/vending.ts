import { defineSpec } from "./define.ts";

/** Vending machine as it should behave. A can costs 10 and there is one in stock. */
export const vendingSpec = defineSpec(["coin5", "coin10", "buy", "refund"], "Stocked0", {
  Stocked0: {
    coin5: ["Stocked5", "balance 5"],
    coin10: ["Stocked10", "balance 10"],
    buy: ["Stocked0", "not enough money"],
    refund: ["Stocked0", "nothing to refund"],
  },
  Stocked5: {
    coin5: ["Stocked10", "balance 10"],
    coin10: ["Stocked5", "coin rejected"],
    buy: ["Stocked5", "not enough money"],
    refund: ["Stocked0", "refunded 5"],
  },
  Stocked10: {
    coin5: ["Stocked10", "coin rejected"],
    coin10: ["Stocked10", "coin rejected"],
    buy: ["SoldOut0", "can dispensed"],
    refund: ["Stocked0", "refunded 10"],
  },
  SoldOut0: {
    coin5: ["SoldOut5", "balance 5"],
    coin10: ["SoldOut10", "balance 10"],
    buy: ["SoldOut0", "not enough money"],
    refund: ["SoldOut0", "nothing to refund"],
  },
  SoldOut5: {
    coin5: ["SoldOut10", "balance 10"],
    coin10: ["SoldOut5", "coin rejected"],
    buy: ["SoldOut5", "not enough money"],
    refund: ["SoldOut0", "refunded 5"],
  },
  SoldOut10: {
    coin5: ["SoldOut10", "coin rejected"],
    coin10: ["SoldOut10", "coin rejected"],
    buy: ["SoldOut10", "sold out"],
    refund: ["SoldOut0", "refunded 10"],
  },
});
