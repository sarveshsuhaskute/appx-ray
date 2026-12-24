import type {
  AppsResponse,
  BugResponse,
  CompareRequest,
  CompareResponse,
  ErrorResponse,
  LearnRequest,
  LearnResponse,
} from "../server/contract.ts";

async function call<T>(path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: body === undefined ? "GET" : "POST",
      headers: { "Content-Type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch {
    throw new Error("Cannot reach the server. Check that it is still running in the terminal.");
  }
  const data = (await response.json().catch(() => null)) as T | ErrorResponse | null;
  if (!response.ok || data === null) {
    const message = data && typeof data === "object" && "error" in data ? data.error : null;
    throw new Error(message ?? `The server answered with an error (${response.status}).`);
  }
  return data as T;
}

export const getApps = () => call<AppsResponse>("/api/apps");
export const learnApp = (request: LearnRequest) => call<LearnResponse>("/api/learn", request);
export const findBugs = (runId: string) => call<BugResponse>("/api/bugs", { runId });
export const compareMethods = (request: CompareRequest) =>
  call<CompareResponse>("/api/compare", request);
