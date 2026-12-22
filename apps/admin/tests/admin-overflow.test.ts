import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vite-plus/test";

const src = (p: string) => readFileSync(resolve(__dirname, "..", p), "utf8");

describe("admin small-screen overflow guards", () => {
  it("sidebar never exceeds the viewport and menu rows fill it", () => {
    expect(src("app/(all)/(dashboard)/sidebar.tsx")).toContain("max-w-[calc(100vw-1rem)]");
    expect(src("app/(all)/(dashboard)/sidebar-menu.tsx")).not.toContain("w-[260px]");
  });
  it("main column and header can shrink", () => {
    expect(src("app/(all)/(dashboard)/layout.tsx")).toContain("w-full min-w-0 flex-col");
    expect(src("components/common/header/index.tsx")).toContain("w-full min-w-0 flex-grow");
  });
  it("fixed widths are capped to the viewport", () => {
    expect(src("components/common/new-user-popup.tsx")).toContain("max-w-[calc(100vw-2rem)]");
    expect(src("components/common/confirm-discard-modal.tsx")).toContain("sm:max-w-[calc(100vw-2rem)]");
    const toolbar = src("components/common/data-view/toolbar.tsx");
    expect(toolbar).toContain("max-w-[calc(100vw-1rem)]");
    expect(toolbar).toContain("min-w-[min(220px,100%)]");
  });
  it("input min widths cannot exceed their container", () => {
    expect(src("app/(all)/(dashboard)/members/member-editor.tsx")).not.toContain("min-w-[220px]");
    expect(src("app/(all)/(dashboard)/members/grant-super-admin.tsx")).toContain("min-w-[min(240px,100%)]");
  });
  it("wide tables scroll inside their own wrapper", () => {
    expect(src("app/(all)/(dashboard)/plaza/plaza-catalog.tsx")).toContain("overflow-x-auto");
    expect(src("app/(all)/(dashboard)/plaza/gift-packs.tsx")).toContain("overflow-x-auto");
  });
  it("page wrappers keep max width paired with w-full", () => {
    expect(src("components/common/page-wrapper.tsx")).toContain("w-full max-w-[1200px]");
    expect(src("app/(all)/(home)/layout.tsx")).toContain("w-full max-w-[1180px]");
  });
});
