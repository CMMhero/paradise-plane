import {
  SapDailyCard,
  SapLabError,
  SapPracticeNext,
  SapPracticeResult,
  SapProgress,
  SapRun,
  type PuzzleDate,
  type SapAnswer,
  type SapArea,
  type SapLabErrorCode,
  type SapRunRequest,
  type SapTrack,
} from "@plaza/contracts";
import type { z } from "zod";
import { UnauthenticatedError } from "./api";
import { apiFetch } from "./api-client";

/** An answer the server refused, with the code the page can act on. */
export class SapLabRequestError extends Error {
  override name = "SapLabRequestError";
  readonly code: SapLabErrorCode;

  constructor(code: SapLabErrorCode) {
    super(code);
    this.code = code;
  }
}

async function requestJson<T>(
  schema: z.ZodType<T>,
  path: string,
  init: { method?: "POST" | "PUT"; body?: string } = {},
): Promise<T> {
  const response = await apiFetch(path, {
    ...init,
    headers: { Accept: "application/json", "Content-Type": "application/json" },
  });
  if (response.status === 401) throw new UnauthenticatedError(false);
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const refused = SapLabError.safeParse(body);
    if (refused.success) throw new SapLabRequestError(refused.data.error);
    throw new Error(`${init.method ?? "GET"} ${path} returned ${response.status}`);
  }
  return schema.parse(body);
}

export const SAP_DAILY_KEY = ["sap-lab", "daily"] as const;
export const SAP_PROGRESS_KEY = ["sap-lab", "progress"] as const;
export const sapPracticeKey = (track: SapTrack, extra: boolean) => ["sap-lab", "practice", track, extra] as const;

export const fetchSapDaily = () => requestJson(SapDailyCard, "/sap-lab/daily");
export const fetchSapProgress = () => requestJson(SapProgress, "/sap-lab/progress");
export const fetchSapPractice = (track: SapTrack, extra: boolean) =>
  requestJson(SapPracticeNext, `/sap-lab/practice/${track}/next${extra ? "?extra=1" : ""}`);

export const postDailyAnswer = (date: PuzzleDate, itemId: string, answer: SapAnswer) =>
  requestJson(SapDailyCard, "/sap-lab/daily/answers", {
    method: "POST",
    body: JSON.stringify({ date, item_id: itemId, answer }),
  });

export const postPracticeAnswer = (itemId: string, answer: SapAnswer) =>
  requestJson(SapPracticeResult, "/sap-lab/practice/answers", {
    method: "POST",
    body: JSON.stringify({ item_id: itemId, answer }),
  });

/** Take one decision of a process run. Answers the run as the server keeps it. */
export const postRunStep = (body: SapRunRequest) =>
  requestJson(SapRun, "/sap-lab/runs", { method: "POST", body: JSON.stringify(body) });

/** Save the area the warm-up leans towards. Answers today's card, made again if it was not started. */
export const putSapArea = (area: SapArea) =>
  requestJson(SapDailyCard, "/sap-lab/area", { method: "PUT", body: JSON.stringify({ area }) });
