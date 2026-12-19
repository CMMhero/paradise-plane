import { describe, expect, it } from "vite-plus/test";
import { resolveViewDeleteTarget } from "@/components/views/delete-view-target";

const view = { id: "v1", project: "p1" };

describe("resolveViewDeleteTarget", () => {
  it("deletes from the workspace Views list (no projectId in the URL) and stays on the list", () => {
    expect(
      resolveViewDeleteTarget({ workspaceSlug: "ws", routeProjectId: undefined, view, pathname: "/ws/workspace-views" })
    ).toEqual({ workspaceSlug: "ws", projectId: "p1", redirectTo: null });
  });

  it("stays on the project views list after deleting a row there", () => {
    expect(
      resolveViewDeleteTarget({ workspaceSlug: "ws", routeProjectId: "p1", view, pathname: "/ws/projects/p1/views" })
        ?.redirectTo
    ).toBeNull();
  });

  it("leaves the view page after deleting the open view", () => {
    expect(
      resolveViewDeleteTarget({
        workspaceSlug: "ws",
        routeProjectId: "p1",
        view,
        pathname: "/ws/projects/p1/views/v1",
      })?.redirectTo
    ).toBe("/ws/projects/p1/views");
  });

  it("prefers the view's own department over the route", () => {
    expect(
      resolveViewDeleteTarget({ workspaceSlug: "ws", routeProjectId: "other", view, pathname: "/ws" })?.projectId
    ).toBe("p1");
  });

  it("refuses when there is no department or workspace", () => {
    expect(
      resolveViewDeleteTarget({
        workspaceSlug: "ws",
        routeProjectId: undefined,
        view: { id: "v", project: undefined as never },
        pathname: "/",
      })
    ).toBeNull();
    expect(resolveViewDeleteTarget({ workspaceSlug: undefined, routeProjectId: "p", view, pathname: "/" })).toBeNull();
  });
});
