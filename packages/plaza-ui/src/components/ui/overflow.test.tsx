import { Window } from "happy-dom";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { cn } from "../../lib/utils";
import { Badge } from "./badge";
import { Button, buttonVariants } from "./button";
import { Section } from "./card";
import { PageHeader } from "./page-header";
import { TableScroll } from "./table-scroll";
import { TOAST_DOCK_CLASS, TOAST_ROOT_CLASS } from "./toast-stack";

/**
 * Stress data for the shared primitives (break-ui): the longest realistic values Plaza shows. The
 * assertions pin the classes that keep each value inside a 320px screen, on the element that needs
 * them, so a later restyle cannot quietly drop them.
 */
const LONG_NAME = "Aleksandra Wiśniewska-Kowalczyk Montgomery-Fitzgerald III";
const LONG_EMAIL = "bartholomew.fitzgerald@northwind-industries-holdings.example.com";
const LONG_LABEL = "Tandai semua notifikasi sebagai sudah dibaca sekarang juga";

const window = new Window({ url: "https://space.test/", width: 320, height: 568 });

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    SVGElement: window.SVGElement,
    Node: window.Node,
    DocumentFragment: window.DocumentFragment,
    MutationObserver: window.MutationObserver,
    NodeFilter: window.NodeFilter,
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    ResizeObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
    DOMRect: window.DOMRect,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  for (const name of [
    "navigator",
    "Event",
    "MouseEvent",
    "KeyboardEvent",
    "PointerEvent",
    "FocusEvent",
    "CustomEvent",
  ] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
afterAll(() => window.close());

async function mount(node: () => import("react").ReactNode) {
  const [React, { createRoot }] = await Promise.all([import("react"), import("react-dom/client")]);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await React.act(async () => root.render(node()));
  return { unmount: () => React.act(async () => root.unmount()).then(() => host.remove()) };
}

const classOf = (selector: string) => document.querySelector(selector)?.getAttribute("class") ?? "";

describe("overlays stay inside a 320px screen", () => {
  test("a dialog caps its height, scrolls, and wraps a long unbroken title", async () => {
    const { Dialog, DialogContent, DialogTitle, DialogDescription, DialogFooter } = await import("./dialog");
    const view = await mount(() => (
      <Dialog open>
        <DialogContent className="sm:max-w-3xl">
          <DialogTitle>{LONG_NAME}</DialogTitle>
          <DialogDescription>{LONG_EMAIL}</DialogDescription>
          <DialogFooter>
            <Button>{LONG_LABEL}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    ));
    const content = classOf('[data-slot="dialog-content"]');
    expect(content).toContain("max-h-[90dvh]");
    expect(content).toContain("overflow-y-auto");
    expect(content).toContain("grid-cols-[minmax(0,1fr)]");
    // A wide dialog keeps a margin on a tablet instead of touching both edges.
    expect(content).toContain("sm:w-[calc(100vw-2rem)]");
    expect(content).toContain("sm:max-w-3xl");
    const title = classOf('[data-slot="dialog-title"]');
    expect(title).toContain("[overflow-wrap:anywhere]");
    expect(title).toContain("pr-8"); // clear of the close button
    expect(title).not.toContain("leading-none"); // a wrapped title must not overlap itself
    expect(classOf('[data-slot="dialog-description"]')).toContain("[overflow-wrap:anywhere]");
    expect(classOf('[data-slot="dialog-footer"]')).toContain("sm:flex-wrap");
    await view.unmount();
  });

  test("a side sheet scrolls and a title clears the close button", async () => {
    const { Sheet, SheetContent, SheetTitle } = await import("./sheet");
    const view = await mount(() => (
      <Sheet open>
        <SheetContent side="right">
          <SheetTitle>{LONG_NAME}</SheetTitle>
        </SheetContent>
      </Sheet>
    ));
    const content = classOf('[data-slot="sheet-content"]');
    expect(content).toContain("data-[side=right]:overflow-y-auto");
    expect(content).toContain("data-[side=top]:max-h-[90dvh]");
    expect(content).toContain("min-w-0");
    expect(classOf('[data-slot="sheet-title"]')).toContain("[overflow-wrap:anywhere]");
    await view.unmount();
  });

  test("a popover is capped to the screen width and pads away from the edges", async () => {
    const { Popover, PopoverContent, PopoverTrigger } = await import("./popover");
    const view = await mount(() => (
      <Popover open>
        <PopoverTrigger>Open</PopoverTrigger>
        <PopoverContent className="w-96">{LONG_EMAIL}</PopoverContent>
      </Popover>
    ));
    const content = classOf('[data-slot="popover-content"]');
    expect(content).toContain("max-w-[calc(100vw-1rem)]");
    expect(content).toContain("max-h-(--radix-popover-content-available-height)");
    expect(content).toContain("[overflow-wrap:anywhere]");
    await view.unmount();
  });

  test("a dropdown menu caps its width and wraps a long item", async () => {
    const { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } =
      await import("./dropdown-menu");
    const view = await mount(() => (
      <DropdownMenu open>
        <DropdownMenuTrigger>Menu</DropdownMenuTrigger>
        <DropdownMenuContent className="w-80">
          <DropdownMenuItem>{LONG_EMAIL}</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    ));
    expect(classOf('[data-slot="dropdown-menu-content"]')).toContain("max-w-[calc(100vw-1rem)]");
    const item = classOf('[data-slot="dropdown-menu-item"]');
    expect(item).toContain("min-w-0");
    expect(item).toContain("[overflow-wrap:anywhere]");
    await view.unmount();
  });

  test("a tooltip never outgrows the screen", async () => {
    const { Tooltip, TooltipContent, TooltipTrigger } = await import("./tooltip");
    const view = await mount(() => (
      <Tooltip open>
        <TooltipTrigger>?</TooltipTrigger>
        <TooltipContent>{LONG_EMAIL}</TooltipContent>
      </Tooltip>
    ));
    const content = classOf('[data-slot="tooltip-content"]');
    expect(content).toContain("max-w-[min(20rem,calc(100vw-1rem))]");
    expect(content).toContain("[overflow-wrap:anywhere]");
    await view.unmount();
  });
});

describe("text and controls in a narrow column", () => {
  test("a button wraps a long label on a phone instead of overflowing", () => {
    const base = buttonVariants();
    expect(base).toContain("max-w-full");
    expect(base).toContain("max-sm:whitespace-normal");
    expect(base).toContain("max-sm:min-h-10");
    // An icon button keeps its square on a phone.
    expect(buttonVariants({ size: "icon" })).toContain("max-sm:size-10");
    expect(buttonVariants({ size: "icon" })).not.toContain("max-sm:h-auto");
    // A caller's own phone height still wins over the wrap-friendly default.
    expect(cn(buttonVariants({ className: "max-sm:h-14" }))).not.toContain("max-sm:h-auto");
  });

  test("a page header wraps a long title and truncates a long back link", () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <PageHeader
          title={LONG_NAME}
          subtitle={LONG_EMAIL}
          back={{ to: "/", label: LONG_LABEL }}
          actions={<Button>{LONG_LABEL}</Button>}
        />
      </MemoryRouter>,
    );
    expect(html).toMatch(/<h1 class="[^"]*min-w-0[^"]*\[overflow-wrap:anywhere\]/);
    expect(html).toMatch(/<span class="truncate">Tandai/);
    expect(html).toMatch(/<p class="[^"]*\[overflow-wrap:anywhere\][^"]*">bartholomew/);
  });

  test("a section title wraps and its action can drop under it", () => {
    const html = renderToStaticMarkup(
      <Section title={LONG_NAME} action={<Button>{LONG_LABEL}</Button>}>
        x
      </Section>,
    );
    expect(html).toMatch(/<section class="flex min-w-0/);
    expect(html).toMatch(/<h2 class="min-w-0[^"]*\[overflow-wrap:anywhere\]/);
    expect(html).toContain("flex-wrap items-center justify-between");
  });

  test("a badge never grows wider than its row", () => {
    const html = renderToStaticMarkup(<Badge>{LONG_LABEL}</Badge>);
    expect(html).toContain("max-w-full");
  });

  test("a wide table scrolls in its own focusable, named region", () => {
    const html = renderToStaticMarkup(
      <TableScroll label="Profile changes">
        <table>
          <tbody>
            <tr>
              <td>{LONG_EMAIL}</td>
            </tr>
          </tbody>
        </table>
      </TableScroll>,
    );
    expect(html).toMatch(/role="region" aria-label="Profile changes" tabindex="0"/);
    expect(html).toContain("overflow-x-auto");
    expect(html).toContain('data-edge="end"');
  });

  test("toasts share one docked column capped to the screen and the safe area", () => {
    expect(TOAST_DOCK_CLASS).toContain("max-h-dvh");
    expect(TOAST_DOCK_CLASS).toContain("max-w-sm");
    expect(TOAST_DOCK_CLASS).toContain("env(safe-area-inset-bottom)");
    expect(TOAST_ROOT_CLASS).toContain("min-w-0");
    expect(TOAST_ROOT_CLASS).toContain("[overflow-wrap:anywhere]");
  });
});
