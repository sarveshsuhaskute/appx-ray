import { defineSpec } from "./define.ts";

/** Shopping cart as it should behave: removing the item also removes the coupon. */
export const cartSpec = defineSpec(["add", "remove", "coupon", "checkout", "pay"], "Empty", {
  Empty: {
    add: ["Cart", "item added"],
    remove: ["Empty", "cart empty"],
    coupon: ["Empty", "cart empty"],
    checkout: ["Empty", "cart empty"],
    pay: ["Empty", "nothing to pay"],
  },
  Cart: {
    add: ["Cart", "cart full"],
    remove: ["Empty", "item removed"],
    coupon: ["CartWithCoupon", "coupon applied"],
    checkout: ["Checkout", "checkout started"],
    pay: ["Cart", "checkout first"],
  },
  CartWithCoupon: {
    add: ["CartWithCoupon", "cart full"],
    remove: ["Empty", "item removed"],
    coupon: ["CartWithCoupon", "coupon already used"],
    checkout: ["CheckoutWithCoupon", "checkout started"],
    pay: ["CartWithCoupon", "checkout first"],
  },
  Checkout: {
    add: ["Checkout", "error"],
    remove: ["Checkout", "error"],
    coupon: ["Checkout", "error"],
    checkout: ["Checkout", "error"],
    pay: ["Paid", "paid 100"],
  },
  CheckoutWithCoupon: {
    add: ["CheckoutWithCoupon", "error"],
    remove: ["CheckoutWithCoupon", "error"],
    coupon: ["CheckoutWithCoupon", "error"],
    checkout: ["CheckoutWithCoupon", "error"],
    pay: ["Paid", "paid 90"],
  },
  Paid: {
    add: ["Cart", "item added"],
    remove: ["Paid", "cart empty"],
    coupon: ["Paid", "cart empty"],
    checkout: ["Paid", "cart empty"],
    pay: ["Paid", "already paid"],
  },
});
