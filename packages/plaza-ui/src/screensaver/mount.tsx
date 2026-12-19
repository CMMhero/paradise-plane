import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { PlazaStandby } from "../standby/standby-route";
import type { PlazaAppProps } from "../plaza-app";

/**
 * The Display, started, inside an element the host owns. It gets a root and a memory router of its
 * own so the host's address bar and router never see it: it reads `?start=manual` from the memory
 * history, and nothing it does navigates the host. Returns the function that removes it.
 */
export function mountPlazaScreensaver(
  container: HTMLElement,
  props: Pick<PlazaAppProps, "basePath" | "getToken" | "workspaceSlug" | "apiBase">,
): () => void {
  const root = createRoot(container);
  root.render(
    <MemoryRouter initialEntries={["/standby?start=manual"]}>
      <PlazaStandby {...props} />
    </MemoryRouter>,
  );
  // Unmounting while React is rendering (the host's cleanup runs mid-commit) is an error, so wait a tick.
  return () => void setTimeout(() => root.unmount());
}
