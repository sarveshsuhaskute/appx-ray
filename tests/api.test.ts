import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApi } from "../src/server/api.ts";
import type { AppsResponse, BugResponse, LearnResponse } from "../src/server/contract.ts";

let server: Server;
let base: string;

beforeAll(async () => {
  server = buildApi().listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => {
  server.close();
});

async function post<T>(path: string, body: unknown): Promise<{ status: number; data: T }> {
  const response = await fetch(base + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
  return { status: response.status, data: (await response.json()) as T };
}

const testing = { method: "w-method", extraStates: 1 };

describe("the API", () => {
  it("lists the apps without mentioning the bugs", async () => {
    const response = await fetch(`${base}/api/apps`);
    const { apps } = (await response.json()) as AppsResponse;
    expect(apps.map((app) => app.id)).toEqual(["otp", "vending", "cart"]);
    expect(JSON.stringify(apps)).not.toMatch(/bug/i);
  });

  it("learns an app, then finds and confirms its bug", async () => {
    const learned = await post<LearnResponse>("/api/learn", { appId: "otp", version: "buggy", testing });
    expect(learned.status).toBe(200);
    expect(Object.keys(learned.data.machine.transitions)).toHaveLength(6);
    expect(learned.data.minimalStates).toBe(6);
    expect(learned.data.guarantee.maxStates).toBe(7);

    const { data } = await post<BugResponse>("/api/bugs", { runId: learned.data.runId });
    if (data.status !== "confirmed") throw new Error(data.explanation);
    expect(data.steps.map((s) => s.action)).toEqual(["request", "wrong", "wrong", "wrong", "resend"]);
  });

  it("reports no bug in the correct version", async () => {
    const learned = await post<LearnResponse>("/api/learn", { appId: "otp", version: "correct", testing });
    const { data } = await post<BugResponse>("/api/bugs", { runId: learned.data.runId });
    expect(data.status).toBe("none");
  });

  it.each([
    ["an unknown app", { appId: "bank", version: "correct", testing }, "Unknown app"],
    ["an unknown version", { appId: "otp", version: "best", testing }, "Version must be"],
    ["no testing method", { appId: "otp", version: "correct" }, "Choose a testing method"],
    [
      "a bound that is too large",
      { appId: "otp", version: "correct", testing: { method: "w-method", extraStates: 9 } },
      "Extra states must be a whole number from 0 to 3",
    ],
    [
      "a missing number",
      { appId: "otp", version: "correct", testing: { method: "random", seed: 1, tests: 10 } },
      "Longest test must be a whole number",
    ],
    ["broken JSON", "{", "JSON"],
  ])("explains %s", async (_, body, message) => {
    const { status, data } = await post<{ error: string }>("/api/learn", body);
    expect(status).toBe(400);
    expect(data.error).toContain(message);
  });

  it("explains that an old run is gone", async () => {
    const { status, data } = await post<{ error: string }>("/api/bugs", { runId: "missing" });
    expect(status).toBe(404);
    expect(data.error).toContain("Press Learn again");
  });
});
