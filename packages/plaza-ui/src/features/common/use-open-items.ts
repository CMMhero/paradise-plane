import { FocusItemList } from "@plaza/contracts";
import { useQuery } from "@tanstack/react-query";
import { apiJson } from "./http";

/** The person's open Space work items, for every picker. Cached for a minute; undefined when Space did not answer. */
export const useOpenItems = () =>
  useQuery({
    queryKey: ["open-items"],
    queryFn: () => apiJson(FocusItemList, "/focus/items"),
    staleTime: 60_000,
    retry: false,
  });
