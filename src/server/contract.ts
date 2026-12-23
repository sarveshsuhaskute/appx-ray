import type { AppInfo, AppVersion } from "../apps/types.ts";
import type { BugReport } from "../bugfinder/findBug.ts";
import type { LearningResult } from "../core/lstar.ts";
import type { Guarantee, TestingOptions } from "../core/testing.ts";

/** What the server and the interface say to each other. */
export interface AppsResponse {
  readonly apps: readonly AppInfo[];
  readonly defaults: { readonly wMethod: TestingOptions; readonly random: TestingOptions };
  readonly maxExtraStates: number;
}

export interface LearnRequest {
  readonly appId: string;
  readonly version: AppVersion;
  readonly testing: TestingOptions;
}

export interface LearnResponse extends LearningResult {
  readonly runId: string;
  readonly guarantee: Guarantee;
  /** Number of classes found by the separate partition-refinement minimiser. */
  readonly minimalStates: number;
}

export interface BugRequest {
  readonly runId: string;
}

export type BugResponse = BugReport;

export interface ErrorResponse {
  readonly error: string;
}
