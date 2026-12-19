import { TabbedPage } from "../../components/ui/tabbed-page";
import { FocusPage } from "../../features/focus";
import { NotesPage } from "../../features/notes";

/** Focus: the timer and the notes next to it. */
export function FocusArea() {
  return (
    <TabbedPage
      title="Focus"
      tabs={[
        { key: "timer", label: "Timer", feature: "focus", content: <FocusPage /> },
        { key: "notes", label: "Notes", feature: "notes", content: <NotesPage /> },
      ]}
    />
  );
}
