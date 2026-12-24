import type { AppInfo } from "../apps/types.ts";
import type { CounterexampleMethod } from "../core/counterexample.ts";
import type { CompareRow, MethodCost } from "../server/contract.ts";

export const METHOD_NAMES: Readonly<Record<CounterexampleMethod, string>> = {
  "all-suffixes": "All suffixes",
  "one-suffix": "One suffix",
};

export type Measure = "learning" | "total";

export const valueOf = (cost: MethodCost, measure: Measure): number =>
  measure === "learning" ? cost.learning : cost.learning + cost.testing;

export function rowName(row: CompareRow, apps: readonly AppInfo[]): string {
  const app = apps.find(({ id }) => id === row.appId);
  return `${app?.name ?? row.appId}, ${app?.releases?.[row.version] ?? row.version}`;
}

/** How "one suffix" compares with "all suffixes" over all rows, in words. */
export function difference(rows: readonly CompareRow[], measure: Measure): string {
  const sum = (method: CounterexampleMethod): number =>
    rows.reduce((total, { costs }) => total + valueOf(costs[method], measure), 0);
  const [all, one] = [sum("all-suffixes"), sum("one-suffix")];
  const percent = Math.round((Math.abs(one - all) / all) * 100);
  if (one === all) return "the same number of";
  if (percent === 0) return "almost the same number of";
  return `${percent}% ${one < all ? "fewer" : "more"}`;
}

/** True if most queries of both methods come from testing, not from learning. */
export function testingDominates(rows: readonly CompareRow[]): boolean {
  const costs = rows.flatMap((row) => Object.values(row.costs));
  const sum = (pick: (cost: MethodCost) => number) =>
    costs.reduce((total, cost) => total + pick(cost), 0);
  return sum((cost) => cost.testing) > sum((cost) => cost.learning);
}
