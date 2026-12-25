import { useEffect, useRef, useSyncExternalStore, type ComponentProps, type MouseEvent, type ReactNode } from "react";
import { Palette } from "lucide-react";
import { Button } from "../../../components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "../../../components/ui/sheet";
import { useFeatures } from "../../../hooks/use-features";
import { scrollToTopOf } from "../../../lib/scroll-to-top-of";
import { cn } from "../../../lib/utils";
import { motionReduced } from "../../../standby/drag";
import { ProfileCard } from "../profile-card";
import { StylePanel } from "./style-panel";
import { useStyleEditor, type StyleEditor } from "./use-style-editor";

/** From this width the panel stands beside the profile; under it, it is a sheet at the bottom. */
const BESIDE = "(min-width: 70rem)";
const subscribe = (onChange: () => void) => {
  const list = window.matchMedia?.(BESIDE);
  list?.addEventListener("change", onChange);
  return () => list?.removeEventListener("change", onChange);
};
const useBeside = () =>
  useSyncExternalStore(
    subscribe,
    () => window.matchMedia?.(BESIDE).matches ?? true,
    () => true,
  );

/** Wearing styles is the Collection's, which goes with the Arena switch. */
export const useCanCustomise = () => useFeatures().isOn("arena");

export function CustomiseButton({ editor }: { editor: StyleEditor }) {
  return (
    <Button
      variant={editor.part ? "outline" : "default"}
      aria-expanded={editor.part !== null}
      onClick={() => (editor.part ? editor.close() : editor.open("border"))}
    >
      <Palette aria-hidden /> {editor.part ? "Done" : "Customize"}
    </Button>
  );
}

/** Your own profile card on a page, with Customize: the card is the live preview of the panel beside it. */
export function CustomisableProfile({
  sub,
  actions,
  ...card
}: { sub: string; actions?: ReactNode } & Omit<ComponentProps<typeof ProfileCard>, "styles" | "onEditPart">) {
  const editor = useStyleEditor(sub);
  const can = useCanCustomise();
  const beside = useBeside();
  const top = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const { part } = editor;
  const open = part !== null;

  // The sheet takes the lower half of a phone: bring the header, which most styles change, into the half that is left.
  useEffect(() => {
    if (open && !beside) scrollToTopOf(top.current, motionReduced() ? "auto" : "smooth");
  }, [open, beside]);
  // Closing gives the focus back to the button that opened it.
  useEffect(() => {
    if (open) return;
    opener.current?.focus({ preventScroll: true });
    opener.current = null;
  }, [open]);
  const remember = (event: MouseEvent) => {
    if (!open) opener.current = (event.target as Element).closest<HTMLElement>("button");
  };

  const panel = part && <StylePanel editor={editor} part={part} name={card.view.display_name || card.view.name} />;
  return (
    <div
      ref={top}
      onClickCapture={remember}
      className={cn(
        "scroll-mt-16",
        open && (beside ? "grid grid-cols-[minmax(0,1fr)_21rem] items-start gap-4" : "pb-[50dvh]"),
      )}
    >
      <ProfileCard
        {...card}
        styles={editor.shown}
        onEditPart={can ? editor.open : undefined}
        actions={
          <>
            {can && <CustomiseButton editor={editor} />}
            {actions}
          </>
        }
      />
      {panel && beside && (
        <aside
          className="sticky top-4 flex h-[min(44rem,calc(100dvh-7rem))] flex-col rounded-2xl border border-subtle bg-surface-1 shadow-raised-200"
          onKeyDown={(event) => event.key === "Escape" && editor.close()}
        >
          {panel}
        </aside>
      )}
      {!beside && (
        <Sheet open={open} modal={false} onOpenChange={(next) => !next && editor.close()}>
          <SheetContent
            side="bottom"
            showCloseButton={false}
            aria-describedby={undefined}
            // Not modal: the profile above it stays in reach, to scroll or to pick another part on.
            onInteractOutside={(event) => event.preventDefault()}
            onOpenAutoFocus={(event) => event.preventDefault()}
            className="gap-0 overflow-hidden data-[side=bottom]:h-[50dvh] data-[side=bottom]:pb-0"
          >
            <SheetTitle className="sr-only">Customize your profile</SheetTitle>
            {panel}
          </SheetContent>
        </Sheet>
      )}
    </div>
  );
}
