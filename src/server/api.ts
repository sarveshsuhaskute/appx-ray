import { randomUUID } from "node:crypto";
import express, { type ErrorRequestHandler, type Express } from "express";
import { APPS, createApp, type AppVersion } from "../apps/index.ts";
import { findBug } from "../bugfinder/findBug.ts";
import { learn } from "../core/lstar.ts";
import { statesOf, type MealyMachine } from "../core/mealy.ts";
import { minimise } from "../core/minimise.ts";
import {
  createTester,
  DEFAULT_RANDOM,
  DEFAULT_W_METHOD,
  guaranteeOf,
  MAX_EXTRA_STATES,
  type Guarantee,
  type TestingOptions,
} from "../core/testing.ts";
import { specOf } from "../specs/index.ts";
import type {
  AppsResponse,
  BugResponse,
  ErrorResponse,
  LearnRequest,
  LearnResponse,
} from "./contract.ts";

/** A mistake in the request, reported to the user as it is. */
class RequestError extends Error {
  readonly status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

interface Run {
  readonly appId: string;
  readonly version: AppVersion;
  readonly machine: MealyMachine;
  readonly guarantee: Guarantee;
}

/** Finished runs are kept in memory only. The oldest is dropped first. */
const MAX_RUNS = 20;

export function buildApi(): Express {
  const server = express();
  const runs = new Map<string, Run>();
  server.use(express.json({ limit: "10kb" }));

  server.get("/api/apps", (_request, response) => {
    const body: AppsResponse = {
      apps: APPS,
      defaults: { wMethod: DEFAULT_W_METHOD, random: DEFAULT_RANDOM },
      maxExtraStates: MAX_EXTRA_STATES,
    };
    response.json(body);
  });

  server.post("/api/learn", (request, response) => {
    const { appId, version, testing } = readLearnRequest(request.body);
    const result = learn(createApp(appId, version), createTester(testing));
    const guarantee = guaranteeOf(testing, result.machine);

    const runId = randomUUID();
    runs.set(runId, { appId, version, machine: result.machine, guarantee });
    if (runs.size > MAX_RUNS) runs.delete(runs.keys().next().value!);

    const minimalStates = statesOf(minimise(result.machine)).length;
    const body: LearnResponse = { ...result, runId, guarantee, minimalStates };
    response.json(body);
  });

  server.post("/api/bugs", (request, response) => {
    const runId = isRecord(request.body) ? request.body["runId"] : undefined;
    const run = typeof runId === "string" ? runs.get(runId) : undefined;
    if (!run) throw new RequestError("That run is no longer available. Press Learn again.", 404);
    // A fresh copy of the app, so that the replay starts from nothing.
    const app = createApp(run.appId, run.version);
    const body: BugResponse = findBug(app, run.machine, specOf(run.appId), run.guarantee);
    response.json(body);
  });

  server.use("/api", (_request, response) => {
    response.status(404).json({ error: "No such address" } satisfies ErrorResponse);
  });

  const onError: ErrorRequestHandler = (error, _request, response, _next) => {
    const status: unknown = isRecord(error) ? error["status"] : undefined;
    if (typeof status === "number" && status >= 400 && status < 500) {
      response.status(status).json({ error: String(error.message) } satisfies ErrorResponse);
      return;
    }
    console.error(error);
    response.status(500).json({ error: "The server failed. See the terminal for details." });
  };
  server.use(onError);
  return server;
}

function readLearnRequest(body: unknown): LearnRequest {
  if (!isRecord(body)) throw new RequestError("Expected a JSON object");
  const { appId, version } = body;
  if (typeof appId !== "string" || !APPS.some((app) => app.id === appId)) {
    throw new RequestError("Unknown app");
  }
  if (version !== "correct" && version !== "buggy") {
    throw new RequestError('Version must be "correct" or "buggy"');
  }
  return { appId, version, testing: readTesting(body["testing"]) };
}

function readTesting(value: unknown): TestingOptions {
  if (!isRecord(value)) throw new RequestError("Choose a testing method");
  let options: TestingOptions;
  if (value["method"] === "w-method") {
    options = { method: "w-method", extraStates: value["extraStates"] as number };
  } else if (value["method"] === "random") {
    options = {
      method: "random",
      seed: value["seed"] as number,
      tests: value["tests"] as number,
      maxLength: value["maxLength"] as number,
    };
  } else {
    throw new RequestError("Unknown testing method");
  }
  try {
    createTester(options); // Checks that every number is a whole number in range.
  } catch (error) {
    if (error instanceof RangeError) throw new RequestError(error.message);
    throw error;
  }
  return options;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
