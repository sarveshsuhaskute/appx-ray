import { defineSpec } from "./define.ts";

/** OTP login as it should behave: once locked, always locked. */
export const otpSpec = defineSpec(
  ["request", "wrong", "correct", "resend", "logout"],
  "Start",
  {
    Start: {
      request: ["Sent0", "OTP sent"],
      wrong: ["Start", "error"],
      correct: ["Start", "error"],
      resend: ["Start", "error"],
      logout: ["Start", "error"],
    },
    Sent0: {
      request: ["Sent0", "error"],
      wrong: ["Sent1", "wrong OTP"],
      correct: ["LoggedIn", "welcome"],
      resend: ["Sent0", "OTP resent"],
      logout: ["Sent0", "error"],
    },
    Sent1: {
      request: ["Sent1", "error"],
      wrong: ["Sent2", "wrong OTP"],
      correct: ["LoggedIn", "welcome"],
      resend: ["Sent1", "OTP resent"],
      logout: ["Sent1", "error"],
    },
    Sent2: {
      request: ["Sent2", "error"],
      wrong: ["Locked", "locked"],
      correct: ["LoggedIn", "welcome"],
      resend: ["Sent2", "OTP resent"],
      logout: ["Sent2", "error"],
    },
    Locked: {
      request: ["Locked", "locked"],
      wrong: ["Locked", "locked"],
      correct: ["Locked", "locked"],
      resend: ["Locked", "locked"],
      logout: ["Locked", "locked"],
    },
    LoggedIn: {
      request: ["LoggedIn", "error"],
      wrong: ["LoggedIn", "error"],
      correct: ["LoggedIn", "error"],
      resend: ["LoggedIn", "error"],
      logout: ["Start", "logged out"],
    },
  },
);
