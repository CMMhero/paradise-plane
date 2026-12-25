import type { PlazaFeature } from "@plaza/contracts";
import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router";
import { useFeatures } from "./hooks/use-features";
import { NotFoundPage } from "./pages/not-found-page";
import { usePlazaLocation } from "./plaza-context";

/** Shows `children` while `feature` is on, and the not-found page otherwise. */
export function Gate({ feature, children }: { feature: PlazaFeature; children: ReactNode }) {
  return useFeatures().isOn(feature) ? children : <NotFoundPage />;
}

/** The same area at its new address, for bookmarks and links from before the menus were merged. */
export function Moved({ to }: { to: string }) {
  const { href } = usePlazaLocation();
  const { search } = useLocation();
  const target = new URL(to, "https://plaza.invalid");
  const params = new URLSearchParams(search);
  // A tab belongs to the page it was on; the new address names its own.
  params.delete("tab");
  for (const [key, value] of target.searchParams) params.set(key, value);
  const query = params.toString();
  return <Navigate to={`${href(target.pathname)}${query ? `?${query}` : ""}`} replace />;
}

/** Plaza has no Home of its own: its widgets live on the host's home page, so `/plaza` goes there. */
export function ToHostHome() {
  return <Navigate to={usePlazaLocation().home} replace />;
}
