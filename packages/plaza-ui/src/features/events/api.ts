import {
  EventAudiences,
  EventDetail,
  EventList,
  EventStandings,
  type EventInputJson,
  type EventPatch,
} from "@plaza/contracts";
import { apiJson } from "../common/http";

const base = (id: string) => `/events/${id}`;

export const fetchEvents = () => apiJson(EventList, "/events");
export const fetchEvent = (id: string) => apiJson(EventDetail, base(id));
export const fetchStandings = (id: string) => apiJson(EventStandings, `${base(id)}/standings`);
export const fetchAudiences = () => apiJson(EventAudiences, "/events/audiences");

export const createEvent = (input: EventInputJson) => apiJson(EventDetail, "/events", { method: "POST", body: input });
export const patchEvent = (id: string, input: EventPatch | EventInputJson) =>
  apiJson(EventDetail, base(id), { method: "PATCH", body: input });
export const cancelEvent = (id: string) => apiJson(EventDetail, `${base(id)}/cancel`, { method: "POST" });

/** Plain-English text for an error code from the events API. */
export function eventErrorText(code: string | null): string {
  switch (code) {
    case "read_only":
      return "You are viewing as someone else; this is read-only.";
    case "forbidden":
      return "Only admins can do that.";
    case "not_found":
      return "That event is gone.";
    case "starts_in_past":
      return "The start has to be now or later.";
    case "locked":
      return "Once an event has started you can only change its text, its badge look and push the end later.";
    case "ends_not_later":
      return "After the start the end can only move later.";
    case "ended":
      return "That event has ended. It can no longer be edited.";
    case "finalized":
      return "The result of that event is already final.";
    case "cancelled":
      return "That event was cancelled.";
    case "multiplier_overlap":
      return "Another XP multiplier event runs at the same time. Two multipliers would stack on the same work.";
    case "empty_audience":
      return "Pick at least one division or department, or choose everyone.";
    case "bad_request":
      return "Something in the form is not valid. Check the fields and try again.";
    default:
      return "Something went wrong. Try again in a moment.";
  }
}
