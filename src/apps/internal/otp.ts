import type { AppVersion } from "../types.ts";
import { unknownAction, type InspectableApp } from "./inspectable.ts";

const ACTIONS = ["request", "wrong", "correct", "resend", "logout"] as const;
const MAX_WRONG = 3;

/**
 * OTP login. The third wrong code locks the account for good.
 * Buggy version: "resend" still works on a locked account and unlocks it.
 */
export class OtpApp implements InspectableApp {
  readonly actions = ACTIONS;
  readonly #version: AppVersion;
  #screen: "start" | "codeSent" | "locked" | "loggedIn" = "start";
  #wrongCount = 0;

  constructor(version: AppVersion) {
    this.#version = version;
  }

  reset(): void {
    this.#screen = "start";
    this.#wrongCount = 0;
  }

  perform(action: string): string {
    if (!(ACTIONS as readonly string[]).includes(action)) unknownAction(action);

    switch (this.#screen) {
      case "start":
        if (action !== "request") return "error";
        this.#screen = "codeSent";
        this.#wrongCount = 0;
        return "OTP sent";

      case "codeSent":
        if (action === "wrong") {
          this.#wrongCount += 1;
          if (this.#wrongCount < MAX_WRONG) return "wrong OTP";
          this.#screen = "locked";
          return "locked";
        }
        if (action === "correct") {
          this.#screen = "loggedIn";
          return "welcome";
        }
        // A new code does not forgive earlier wrong attempts.
        if (action === "resend") return "OTP resent";
        return "error";

      case "locked":
        if (this.#version === "buggy" && action === "resend") {
          this.#screen = "codeSent";
          this.#wrongCount = 0;
          return "OTP resent";
        }
        return "locked";

      case "loggedIn":
        if (action !== "logout") return "error";
        this.#screen = "start";
        return "logged out";
    }
  }

  peekState(): string {
    switch (this.#screen) {
      case "start":
        return "Start";
      case "codeSent":
        return `Sent${this.#wrongCount}`;
      case "locked":
        return "Locked";
      case "loggedIn":
        return "LoggedIn";
    }
  }
}
