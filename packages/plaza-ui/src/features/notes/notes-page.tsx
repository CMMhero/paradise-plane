import type { Note } from "@plaza/contracts";
import { NotebookPen } from "lucide-react";
import { useState } from "react";
import { NoteCard } from "./note-card";
import { NoteDialog } from "./note-dialog";
import { QuickAdd } from "./quick-add";
import { Button } from "../../components/ui/button";
import { useNotes } from "./use-notes";

export function NotesPage() {
  const notes = useNotes();
  const [editing, setEditing] = useState<Note | null>(null);

  return (
    <section className="flex flex-col gap-6">
      <header className="flex items-start gap-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent-primary/10 text-accent-primary">
          <NotebookPen className="size-5" aria-hidden />
        </span>
        <div className="flex flex-col gap-1">
          <h1 className="text-24 font-semibold tracking-tight">Notes</h1>
          <p className="text-secondary">Private notes. You can use Markdown.</p>
        </div>
      </header>

      <QuickAdd />

      <section aria-labelledby="notes-heading" className="flex flex-col gap-3">
        <h2 id="notes-heading" className="text-14 font-semibold">
          Your notes
        </h2>
        {notes.isError ? (
          <div className="flex items-center gap-3">
            <p className="text-14 text-secondary">Notes did not load.</p>
            <Button variant="outline" onClick={() => void notes.refetch()}>
              Try again
            </Button>
          </div>
        ) : !notes.data ? (
          <p className="text-14 text-secondary" role="status">
            Loading notes…
          </p>
        ) : notes.data.length === 0 ? (
          <p className="text-14 text-secondary">No notes yet. Type one above.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {notes.data.map((note) => (
              <NoteCard key={note.id} note={note} onEdit={() => setEditing(note)} />
            ))}
          </div>
        )}
      </section>

      {editing && <NoteDialog key={editing.id} note={editing} onClose={() => setEditing(null)} />}
    </section>
  );
}
