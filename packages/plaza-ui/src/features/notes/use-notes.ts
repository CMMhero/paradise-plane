import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createNote, deleteNote, fetchNotes, updateNote } from "./notes-api";

const NOTES = ["notes"] as const;

export const useNotes = () => useQuery({ queryKey: NOTES, queryFn: fetchNotes });

function useRefreshing<V, R>(run: (variables: V) => Promise<R>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSettled: () => client.invalidateQueries({ queryKey: NOTES }),
  });
}

export const useCreateNote = () => useRefreshing(createNote);
export const useUpdateNote = () =>
  useRefreshing(({ id, input }: { id: string; input: Parameters<typeof updateNote>[1] }) => updateNote(id, input));
export const useDeleteNote = () => useRefreshing(deleteNote);
