import type { DocumentApi } from "./types";
import { createLiveApi } from "./live";
import { createMockApi } from "./mock";

export const API_MODE: "mock" | "live" = process.env.NEXT_PUBLIC_API_MODE === "live" ? "live" : "mock";

let instance: DocumentApi | null = null;

/** The one place the UI gets its backend from. Switch with NEXT_PUBLIC_API_MODE. */
export function getApi(): DocumentApi {
  if (!instance) instance = API_MODE === "live" ? createLiveApi() : createMockApi();
  return instance;
}

export * from "./types";
export * from "./errors";
