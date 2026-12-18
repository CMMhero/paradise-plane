import { FocusMe, type FocusSettings } from "@plaza/contracts";
import { z } from "zod";
import { apiJson } from "../common/http";

export const fetchFocus = () => apiJson(FocusMe, "/focus/me");
export const startFocus = (issueId: string | null) =>
  apiJson(FocusMe, "/focus/start", { method: "POST", body: { issue_id: issueId } });
export const timerAction = (action: "pause" | "resume" | "finish" | "cancel") =>
  apiJson(FocusMe, `/focus/${action}`, { method: "POST" });
export const sendHeartbeat = () => apiJson(z.undefined(), "/focus/heartbeat", { method: "POST" });
export const answerBlock = (id: number, answer: "confirm" | "discard") =>
  apiJson(FocusMe, `/focus/blocks/${id}/${answer}`, { method: "POST" });
export const saveFocusSettings = (settings: FocusSettings) =>
  apiJson(FocusMe, "/focus/settings", { method: "PUT", body: settings });

export type TimerAction = Parameters<typeof timerAction>[0];

/** Why a timer request failed, in words for the person. */
export function focusErrorText(code: string | null): string {
  switch (code) {
    case "already_active":
      return "A timer is already running. Finish it first.";
    case "item_not_open":
      return "That work item is no longer open. Pick another.";
    case "space_unavailable":
      return "Space is not answering right now. You can still start without a work item.";
    case "not_found":
      return "That was already answered.";
    case "no_timer":
      return "There is no timer to change. It may have ended on another device.";
    default:
      return "Something went wrong. Try again.";
  }
}
