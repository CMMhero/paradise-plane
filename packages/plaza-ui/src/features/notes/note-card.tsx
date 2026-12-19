import type { Note } from "@plaza/contracts";
import { Link2, Pencil, Trash2 } from "lucide-react";
import { Button } from "../../components/ui/button";
import { useDeleteNote } from "./use-notes";
import { MarkdownView } from "./markdown-view";

export function NoteCard({ note, onEdit }: { note: Note; onEdit: () => void }) {
  const remove = useDeleteNote();
  return (
    <article
      className="flex min-w-0 flex-col gap-2 rounded-xl border bg-layer-1 p-3 sm:p-4"
      aria-labelledby={`note-${note.id}`}
    >
      <div className="flex items-start gap-2">
        <h3 id={`note-${note.id}`} className="min-w-0 flex-1 text-14 font-semibold wrap-anywhere">
          {note.title}
        </h3>
        <Button variant="ghost" size="icon-sm" aria-label={`Edit ${note.title}`} onClick={onEdit}>
          <Pencil />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Delete ${note.title}`}
          disabled={remove.isPending}
          onClick={() => {
            if (window.confirm(`Delete "${note.title}"?`)) remove.mutate(note.id);
          }}
        >
          <Trash2 />
        </Button>
      </div>
      <MarkdownView source={note.body} />
      {note.item && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-layer-2 px-2.5 py-0.5 text-12 font-medium">
            <Link2 className="size-3" aria-hidden />
            {note.item.ref}
          </span>
        </div>
      )}
    </article>
  );
}
