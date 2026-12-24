import { defineSpec } from "./define.ts";

/**
 * A cache with room for both keys, as its documentation describes it: `get`
 * returns the value that was stored under that key, until the key is deleted.
 */
export const lruCacheSpec = defineSpec(["set A", "set B", "get A", "delete A"], "Empty", {
  Empty: {
    "set A": ["HasA", "size 1"],
    "set B": ["HasB", "size 1"],
    "get A": ["Empty", "not found"],
    "delete A": ["Empty", "size 0"],
  },
  HasA: {
    "set A": ["HasA", "size 1"],
    "set B": ["HasBoth", "size 2"],
    "get A": ["HasA", "value A"],
    "delete A": ["Empty", "size 0"],
  },
  HasB: {
    "set A": ["HasBoth", "size 2"],
    "set B": ["HasB", "size 1"],
    "get A": ["HasB", "not found"],
    "delete A": ["HasB", "size 1"],
  },
  HasBoth: {
    "set A": ["HasBoth", "size 2"],
    "set B": ["HasBoth", "size 2"],
    "get A": ["HasBoth", "value A"],
    "delete A": ["HasB", "size 1"],
  },
});
