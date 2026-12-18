import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createNote,
  createReminder,
  deleteNote,
  deleteReminder,
  fetchNotes,
  fetchReminders,
  updateNote,
} from "./notes-api";

const NOTES = ["notes"] as const;
const REMINDERS = ["reminders"] as const;

export const useNotes = () => useQuery({ queryKey: NOTES, queryFn: fetchNotes });
export const useReminders = () => useQuery({ queryKey: REMINDERS, queryFn: fetchReminders, refetchInterval: 60_000 });

function useRefreshing<V, R>(run: (variables: V) => Promise<R>, keys: readonly (readonly string[])[]) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSettled: () => Promise.all(keys.map((queryKey) => client.invalidateQueries({ queryKey }))),
  });
}

export const useCreateNote = () => useRefreshing(createNote, [NOTES]);
export const useUpdateNote = () =>
  useRefreshing(
    ({ id, input }: { id: string; input: Parameters<typeof updateNote>[1] }) => updateNote(id, input),
    [NOTES],
  );
/** A note takes its reminders with it, so both lists refresh. */
export const useDeleteNote = () => useRefreshing(deleteNote, [NOTES, REMINDERS]);
export const useCreateReminder = () => useRefreshing(createReminder, [REMINDERS]);
export const useDeleteReminder = () => useRefreshing(deleteReminder, [REMINDERS]);
