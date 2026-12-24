/**
 * The only view of an app that the learner and testers are allowed to have.
 * There is deliberately no way to ask which state the app is in.
 */
export interface BlackBoxApp {
  /** The input alphabet: every action the app accepts. */
  readonly actions: readonly string[];
  /** Put the app back into its initial state. */
  reset(): void;
  /** Perform one action and return the message the app shows. */
  perform(action: string): string;
}

export type AppVersion = "correct" | "buggy";

export interface AppInfo {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  /** Set only for software from elsewhere: the published release behind each version. */
  readonly releases?: Readonly<Record<AppVersion, string>>;
}
