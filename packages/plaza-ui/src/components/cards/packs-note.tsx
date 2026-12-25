import { jakartaDay, weekStartOf } from "@plaza/contracts";
import { Gift, X } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { useFeatures } from "../../hooks/use-features";
import { useCardsMe } from "../../lib/cards-api";
import { useItemPacks } from "../../lib/packs-api";
import { usePlazaLocation } from "../../plaza-context";
import { Button } from "../ui/button";

const HIDDEN_KEY = "plaza:packs-note-hidden";

// Storage can be blocked: the note then comes back on the next visit.
const readHidden = () => {
  try {
    return localStorage.getItem(HIDDEN_KEY);
  } catch {
    return null;
  }
};

export const packsNoteText = (count: number) => `You have ${count} ${count === 1 ? "pack" : "packs"} to open`;

/** One quiet line over the Home board while card or item packs wait. Closing it hides it for the rest of the week. */
export function PacksNote() {
  const { isOn } = useFeatures();
  return isOn("arena") ? <Note /> : null;
}

function Note() {
  const { href } = usePlazaLocation();
  const cards = useCardsMe({ poll: false }).data?.packs.length ?? 0;
  const items = useItemPacks().data?.packs.length ?? 0;
  const week = weekStartOf(jakartaDay(new Date()));
  const [hidden, setHidden] = useState(readHidden);
  if (cards + items === 0 || hidden === week) return null;
  const close = () => {
    setHidden(week);
    try {
      localStorage.setItem(HIDDEN_KEY, week);
    } catch {
      // Hidden until the page is loaded again.
    }
  };
  return (
    <div className="flex items-center gap-2 rounded-lg bg-layer-1 py-1 pr-1 pl-3 text-13" data-testid="packs-note">
      <Gift className="size-4 shrink-0 text-accent-primary" aria-hidden />
      <p className="min-w-0 flex-1">{packsNoteText(cards + items)}</p>
      <Button asChild variant="ghost" size="sm" className="max-sm:h-11">
        <Link to={href(cards > 0 ? "/collection/open" : "/collection/shop?tab=packs")}>Open</Link>
      </Button>
      <Button
        variant="ghost"
        size="sm"
        className="text-secondary max-sm:size-11"
        aria-label="Hide until next week"
        onClick={close}
      >
        <X className="size-4" aria-hidden />
      </Button>
    </div>
  );
}
