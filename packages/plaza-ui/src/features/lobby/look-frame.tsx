import { Tabs as TabsPrimitive } from "radix-ui";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cn } from "../../lib/utils";
import { previewHeights, studioLayout } from "./look-layout";

type Props = {
  header: ReactNode;
  /** The live preview; it fills a box this frame sizes. */
  stage: ReactNode;
  tabs: readonly (readonly [string, string])[];
  tab: string;
  onTab: (tab: string) => void;
  /** Search results show instead of a category: none is marked. */
  searching: boolean;
  tools: ReactNode;
  /** The save bar, always at the bottom. */
  bar: ReactNode;
  onKeyDown: (event: KeyboardEvent) => void;
  children: ReactNode;
};

/**
 * The look editor's frame. The preview is always in view: on top in a narrow box, where scrolling
 * the parts shrinks it to about two thirds and no further, and at the left of a wide one. The
 * categories, the save bar and the header stay put; only the parts scroll. It measures its own box
 * (look-layout.ts), so the panel, the phone sheet, a phone on its side and the full screen studio
 * all get what fits.
 */
export function LookFrame({ header, stage, tabs, tab, onTab, searching, tools, bar, onKeyDown, children }: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ width: 352, height: 620, chips: 52 });
  const layout = studioLayout(box.width, box.height);
  useLayoutEffect(() => {
    const root = boxRef.current;
    const head = headRef.current;
    if (!root || !head) return;
    const measure = () => {
      const next = { width: root.clientWidth, height: root.clientHeight, chips: head.offsetHeight };
      if (next.width > 0)
        setBox((old) =>
          old.width === next.width && old.height === next.height && old.chips === next.chips ? old : next,
        );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    observer.observe(head);
    return () => observer.disconnect();
    // Each layout has its own category strip to measure.
  }, [layout]);

  const stacked = layout === "stack";
  const { open, shut } = previewHeights(box.height);

  /** The pinned preview follows the scroll one to one, straight on the element: no render per frame. */
  const follow = useCallback(() => {
    const pane = stageRef.current;
    const list = scrollRef.current;
    if (!pane || !list) return;
    if (!stacked) {
      pane.style.height = "";
      pane.style.removeProperty("--stage-open");
      pane.style.removeProperty("--stage-k");
      return;
    }
    const height = Math.max(shut, open - Math.max(0, list.scrollTop));
    pane.style.height = `${height}px`;
    pane.style.setProperty("--stage-open", `${open}px`);
    pane.style.setProperty("--stage-k", String(height / open));
  }, [stacked, open, shut]);
  useLayoutEffect(follow, [follow]);

  // Another category starts at its top, with the preview as small as it already was.
  useLayoutEffect(() => {
    const list = scrollRef.current;
    if (!list) return;
    list.scrollTop = stacked ? Math.min(list.scrollTop, open - shut) : 0;
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- only a new page moves the list
  }, [tab, searching]);
  // The chosen category is never scrolled out of sight.
  useEffect(() => {
    const chip = headRef.current?.querySelector<HTMLElement>("[data-state='active']");
    const strip = chip?.parentElement;
    if (!chip || !strip || strip.scrollWidth <= strip.clientWidth) return;
    strip.scrollTo({ left: chip.offsetLeft - (strip.clientWidth - chip.offsetWidth) / 2, behavior: "smooth" });
  }, [tab, layout]);

  const chips = (
    <TabsPrimitive.List
      aria-label="Categories"
      className={cn(
        "relative flex gap-1",
        layout === "wide"
          ? "w-32 flex-col p-2"
          : // A finger swipes the strip; a mouse sees every category at once.
            "flex-wrap px-3 py-1 [scrollbar-width:none] pointer-coarse:flex-nowrap pointer-coarse:snap-x pointer-coarse:overflow-x-auto pointer-coarse:[mask-image:linear-gradient(to_right,transparent,#000_12px,#000_calc(100%-24px),transparent)]",
      )}
    >
      {tabs.map(([id, label]) => (
        <TabsPrimitive.Trigger
          key={id}
          value={id}
          className={cn(
            "inline-flex h-9 shrink-0 snap-center items-center rounded-full px-3 text-13 font-medium text-secondary transition-colors outline-none hover:bg-layer-transparent-hover hover:text-primary focus-visible:ring-2 focus-visible:ring-accent-strong data-[state=active]:bg-accent-subtle data-[state=active]:text-accent-primary pointer-coarse:h-11 pointer-coarse:px-4",
            layout === "wide" && "rounded-lg",
          )}
        >
          {label}
        </TabsPrimitive.Trigger>
      ))}
    </TabsPrimitive.List>
  );
  const stagePane = (
    <div
      ref={stageRef}
      data-look-stage
      className={cn("relative shrink-0 overflow-hidden bg-layer-2", stacked ? "mx-3 rounded-xl" : "h-full rounded-xl")}
    >
      {stage}
    </div>
  );
  // 8: the gap over the preview.
  const pad = stacked ? { "--head": `${open + box.chips + 8}px`, "--shut": `${shut + box.chips + 8}px` } : {};
  const list = (
    <div
      ref={scrollRef}
      onScroll={follow}
      data-look-parts
      className="@container/parts min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain"
      style={{ ...pad, paddingTop: "var(--head, 0px)", scrollPaddingTop: "var(--shut, 0px)" } as CSSProperties}
    >
      <div className="flex flex-col gap-4 px-3 pt-2 pb-4">
        {tools}
        <TabsPrimitive.Content value={tab} tabIndex={-1} className="flex flex-col gap-4 outline-none">
          {children}
        </TabsPrimitive.Content>
      </div>
    </div>
  );

  return (
    <TabsPrimitive.Root
      value={tab}
      onValueChange={onTab}
      orientation={layout === "wide" ? "vertical" : "horizontal"}
      activationMode="manual"
      asChild
    >
      <section
        aria-labelledby="avatar-heading"
        className="flex h-full min-h-0 flex-1 flex-col"
        onKeyDown={onKeyDown}
        data-look-layout={layout}
      >
        {header}
        <div ref={boxRef} className="relative flex min-h-0 flex-1">
          {stacked ? (
            <>
              <div className="absolute inset-x-0 top-0 z-10 bg-surface-1 pt-2">
                {stagePane}
                <div ref={headRef}>{chips}</div>
              </div>
              {list}
            </>
          ) : (
            <>
              <div
                className={cn(
                  "shrink-0 py-2 pl-3",
                  layout === "wide" ? "w-[40%] max-w-2xl" : box.width < 560 ? "w-[37%]" : "w-[42%]",
                )}
              >
                {stagePane}
              </div>
              <div className={cn("flex min-w-0 flex-1", layout === "wide" ? "flex-row" : "flex-col")}>
                <div ref={headRef} className="shrink-0">
                  {chips}
                </div>
                <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                  {list}
                  {bar}
                </div>
              </div>
            </>
          )}
        </div>
        {stacked && bar}
      </section>
    </TabsPrimitive.Root>
  );
}
