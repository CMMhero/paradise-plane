import type { EventDetail, EventInputJson, EventPatch } from "@plaza/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as api from "./api";

const ROOT = ["events"] as const;
/** TODO(M7): replace this polling with a push from the realtime hub once it exists. */
export const STANDINGS_POLL_MS = 30_000;

export const useEvents = () =>
  useQuery({ queryKey: [...ROOT, "list"], queryFn: api.fetchEvents, refetchInterval: 60_000 });

export const useEvent = (id: string) =>
  useQuery({
    queryKey: [...ROOT, "event", id],
    queryFn: () => api.fetchEvent(id),
    refetchInterval: (query) => (["live", "finalizing"].includes(query.state.data?.status ?? "") ? 60_000 : false),
    retry: (count, error) => !(error instanceof Error && "status" in error && error.status === 404) && count < 2,
  });

/** Polls while the event can still move: live, or ended and waiting to be frozen. */
export const useStandings = (id: string) =>
  useQuery({
    queryKey: [...ROOT, "standings", id],
    queryFn: () => api.fetchStandings(id),
    refetchInterval: (query) => (query.state.data?.frozen === false ? STANDINGS_POLL_MS : false),
    retry: (count, error) => !(error instanceof Error && "status" in error && error.status === 404) && count < 2,
  });

export const useAudiences = (enabled: boolean) =>
  useQuery({ queryKey: [...ROOT, "audiences"], queryFn: api.fetchAudiences, enabled, staleTime: 60_000 });

function useRefresh() {
  const client = useQueryClient();
  return (event?: EventDetail) => {
    if (event) client.setQueryData([...ROOT, "event", event.id], event);
    void client.invalidateQueries({ queryKey: [...ROOT, "list"] });
    if (event) void client.invalidateQueries({ queryKey: [...ROOT, "standings", event.id] });
  };
}

export function useCreateEvent() {
  const refresh = useRefresh();
  return useMutation({ mutationFn: (input: EventInputJson) => api.createEvent(input), onSuccess: refresh });
}

export function useUpdateEvent(id: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (input: EventPatch | EventInputJson) => api.patchEvent(id, input),
    onSuccess: refresh,
  });
}

export function useCancelEvent(id: string) {
  const refresh = useRefresh();
  return useMutation({ mutationFn: () => api.cancelEvent(id), onSuccess: refresh });
}
