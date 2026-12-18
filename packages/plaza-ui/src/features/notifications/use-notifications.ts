import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchNotifications, markRead } from "./notifications-api";

const NOTIFICATIONS = ["notifications"] as const;

/** The bell. Polled every 30 seconds, and whenever the tab regains focus. */
export const useNotifications = () =>
  useQuery({
    queryKey: NOTIFICATIONS,
    queryFn: fetchNotifications,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
  });

export function useMarkRead() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: markRead,
    onSettled: () => client.invalidateQueries({ queryKey: NOTIFICATIONS }),
  });
}
