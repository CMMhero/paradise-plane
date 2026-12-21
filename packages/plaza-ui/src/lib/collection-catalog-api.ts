import { CollectionCatalog } from "@plaza/contracts";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "./api-client";

/** Admin only: every collectible with its unlock rule and how many active members own it. Counts are cached 60 s by the server. */
export const COLLECTION_CATALOG_KEY = ["collection", "admin", "catalog"] as const;

export async function fetchCollectionCatalog(): Promise<CollectionCatalog> {
  const response = await apiFetch("/collection/admin/catalog", {
    method: "GET",
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw new Error(`http_${response.status}`);
  return CollectionCatalog.parse(await response.json());
}

export function useCollectionCatalog(enabled = true) {
  return useQuery({
    queryKey: COLLECTION_CATALOG_KEY,
    queryFn: fetchCollectionCatalog,
    enabled,
    staleTime: 60_000,
  });
}
