import { describe, expect, it } from "vitest";
import { APPS, createApp, type AppVersion, type BlackBoxApp } from "../src/apps/index.ts";
import { realMachine, type RealMachine } from "./helpers/groundTruth.ts";

type Table = RealMachine["table"];

/** Expand a row, filling every action that is not listed with a self-loop. */
function row(state: string, actions: string[], other: string, listed: Table[string]) {
  return Object.fromEntries(actions.map((a) => [a, listed[a] ?? [state, other]])) as Table[string];
}

const OTP = ["request", "wrong", "correct", "resend", "logout"];
const sent = (state: string, wrong: [string, string]) =>
  row(state, OTP, "error", {
    wrong,
    correct: ["LoggedIn", "welcome"],
    resend: [state, "OTP resent"],
  });

const otpCorrect: Table = {
  Start: row("Start", OTP, "error", { request: ["Sent0", "OTP sent"] }),
  Sent0: sent("Sent0", ["Sent1", "wrong OTP"]),
  Sent1: sent("Sent1", ["Sent2", "wrong OTP"]),
  Sent2: sent("Sent2", ["Locked", "locked"]),
  Locked: row("Locked", OTP, "locked", {}),
  LoggedIn: row("LoggedIn", OTP, "error", { logout: ["Start", "logged out"] }),
};
const otpBuggy: Table = {
  ...otpCorrect,
  Locked: row("Locked", OTP, "locked", { resend: ["Sent0", "OTP resent"] }),
};

const vending = (buggy: boolean): Table => {
  const table: Table = {};
  for (const stock of ["Stocked", "Empty"]) {
    const [b0, b5, b10] = [0, 5, 10].map((b) => `Balance${b}-${stock}`) as [string, string, string];
    table[b0] = {
      coin5: [b5, "balance 5"],
      coin10: [b10, "balance 10"],
      buy: [b0, "not enough money"],
      refund: [b0, "nothing to refund"],
    };
    table[b5] = {
      coin5: [b10, "balance 10"],
      coin10: [b5, "coin rejected"],
      buy: [b5, "not enough money"],
      refund: [buggy ? b5 : b0, "refunded 5"],
    };
    table[b10] = {
      coin5: [b10, "coin rejected"],
      coin10: [b10, "coin rejected"],
      buy: stock === "Stocked" ? ["Balance0-Empty", "can dispensed"] : [b10, "sold out"],
      refund: [buggy ? b10 : b0, "refunded 10"],
    };
  }
  return table;
};

const CART = ["add", "remove", "coupon", "checkout", "pay"];
const cartCorrect: Table = {
  Empty: row("Empty", CART, "cart empty", {
    add: ["Cart", "item added"],
    pay: ["Empty", "nothing to pay"],
  }),
  Cart: {
    add: ["Cart", "cart full"],
    remove: ["Empty", "item removed"],
    coupon: ["Cart+Coupon", "coupon applied"],
    checkout: ["Checkout", "checkout started"],
    pay: ["Cart", "checkout first"],
  },
  "Cart+Coupon": {
    add: ["Cart+Coupon", "cart full"],
    remove: ["Empty", "item removed"],
    coupon: ["Cart+Coupon", "coupon already used"],
    checkout: ["Checkout+Coupon", "checkout started"],
    pay: ["Cart+Coupon", "checkout first"],
  },
  Checkout: row("Checkout", CART, "error", { pay: ["Paid", "paid 100"] }),
  "Checkout+Coupon": row("Checkout+Coupon", CART, "error", { pay: ["Paid", "paid 90"] }),
  Paid: row("Paid", CART, "cart empty", {
    add: ["Cart", "item added"],
    pay: ["Paid", "already paid"],
  }),
};
const cartBuggy: Table = {
  ...cartCorrect,
  "Cart+Coupon": { ...cartCorrect["Cart+Coupon"]!, remove: ["Empty+Coupon", "item removed"] },
  "Empty+Coupon": row("Empty+Coupon", CART, "cart empty", {
    add: ["Cart+Coupon", "item added"],
    pay: ["Empty+Coupon", "nothing to pay"],
  }),
};

const EXPECTED: Record<string, Record<AppVersion, Table>> = {
  otp: { correct: otpCorrect, buggy: otpBuggy },
  vending: { correct: vending(false), buggy: vending(true) },
  cart: { correct: cartCorrect, buggy: cartBuggy },
};

const VERSIONS: AppVersion[] = ["correct", "buggy"];
/** The apps written for this project. tests/realPackage.test.ts covers the other one. */
const SAMPLES = Object.keys(EXPECTED).flatMap((id) => VERSIONS.map((version) => ({ id, version })));
const ALL = APPS.flatMap(({ id }) => VERSIONS.map((version) => ({ id, version })));

function run(app: BlackBoxApp, word: readonly string[]): string[] {
  app.reset();
  return word.map((action) => app.perform(action));
}

/** Every word over the alphabet with exactly `length` letters. */
function wordsOfLength(actions: readonly string[], length: number): string[][] {
  if (length === 0) return [[]];
  return wordsOfLength(actions, length - 1).flatMap((w) => actions.map((a) => [...w, a]));
}

/** Brute force: all shortest words on which the two versions disagree. */
function shortestDifferences(id: string, maxLength: number): string[][] {
  const correct = createApp(id, "correct");
  const buggy = createApp(id, "buggy");
  for (let length = 1; length <= maxLength; length++) {
    const found = wordsOfLength(correct.actions, length).filter(
      (word) => run(correct, word).join("|") !== run(buggy, word).join("|"),
    );
    if (found.length > 0) return found;
  }
  return [];
}

describe.each(SAMPLES)("$id ($version)", ({ id, version }) => {
  it("has exactly the intended transitions and outputs", () => {
    expect(realMachine(id, version).table).toEqual(EXPECTED[id]![version]);
  });

  it("has between 4 and 10 states", () => {
    const count = Object.keys(realMachine(id, version).table).length;
    expect(count).toBeGreaterThanOrEqual(4);
    expect(count).toBeLessThanOrEqual(10);
  });

  it("has no two states that behave the same", () => {
    const { table, actions } = realMachine(id, version);
    const words = wordsOfLength(actions, 3);
    const signatures = Object.keys(table).map((start) =>
      words
        .map((word) => {
          let state = start;
          return word.map((action) => {
            const [next, output] = table[state]![action]!;
            state = next;
            return output;
          });
        })
        .join("|"),
    );
    expect(new Set(signatures).size).toBe(signatures.length);
  });

});

describe.each(ALL)("$id ($version) as a black box", ({ id, version }) => {
  it("is deterministic and fully restored by reset", () => {
    const app = createApp(id, version);
    const words = wordsOfLength(app.actions, 4);
    const first = words.map((word) => run(app, word));
    const again = words.map((word) => run(app, word));
    const fresh = words.map((word) => run(createApp(id, version), word));
    expect(again).toEqual(first);
    expect(fresh).toEqual(first);
  });

  it("exposes only actions, reset and perform", () => {
    const app = createApp(id, version);
    expect(Reflect.ownKeys(app).sort()).toEqual(["actions", "perform", "reset"]);
    expect(Object.getPrototypeOf(app)).toBe(Object.prototype);
    expect(Object.isFrozen(app)).toBe(true);
  });

  it("rejects an action outside its alphabet", () => {
    expect(() => createApp(id, version).perform("hack")).toThrow("Unknown action");
  });
});

describe("the planted bugs", () => {
  it("OTP: one shortest sequence, and it unlocks a locked account", () => {
    const word = ["request", "wrong", "wrong", "wrong", "resend"];
    expect(shortestDifferences("otp", 6)).toEqual([word]);
    expect(run(createApp("otp", "correct"), word).at(-1)).toBe("locked");
    expect(run(createApp("otp", "buggy"), word).at(-1)).toBe("OTP resent");
  });

  it("vending: three steps, refund pays out but keeps the balance", () => {
    const found = shortestDifferences("vending", 5);
    expect(found).toContainEqual(["coin5", "refund", "coin5"]);
    expect(found.every((word) => word.length === 3 && word[1] === "refund")).toBe(true);
  });

  it("cart: one shortest sequence, the coupon survives removal", () => {
    const word = ["add", "coupon", "remove", "add", "coupon"];
    expect(shortestDifferences("cart", 6)).toEqual([word]);
    expect(run(createApp("cart", "correct"), word).at(-1)).toBe("coupon applied");
    expect(run(createApp("cart", "buggy"), word).at(-1)).toBe("coupon already used");
  });
});

it("refuses an unknown app", () => {
  expect(() => createApp("nope", "correct")).toThrow("Unknown app");
});
