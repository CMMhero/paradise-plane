import { Note, NoteList, Reminder, ReminderList, type NoteInput, type ReminderInput } from "@plaza/contracts";
import { z } from "zod";
import { apiJson } from "../common/http";

const Nothing = z.undefined();

export const fetchNotes = () => apiJson(NoteList, "/notes");
export const createNote = (input: NoteInput) => apiJson(Note, "/notes", { method: "POST", body: input });
export const updateNote = (id: string, input: NoteInput) =>
  apiJson(Note, `/notes/${id}`, { method: "PUT", body: input });
export const deleteNote = (id: string) => apiJson(Nothing, `/notes/${id}`, { method: "DELETE" });

export const fetchReminders = () => apiJson(ReminderList, "/reminders");
export const createReminder = (input: ReminderInput) =>
  apiJson(Reminder, "/reminders", { method: "POST", body: input });
export const deleteReminder = (id: string) => apiJson(Nothing, `/reminders/${id}`, { method: "DELETE" });

export function notesErrorText(code: string | null): string {
  switch (code) {
    case "item_not_open":
      return "That work item is no longer open. Pick another.";
    case "space_unavailable":
      return "Space is not answering right now. Save without a work item, or try again.";
    case "past":
      return "That time has already passed.";
    case "too_far":
      return "Reminders can be at most a year ahead.";
    case "not_found":
      return "That was already removed.";
    default:
      return "Something went wrong. Try again.";
  }
}
