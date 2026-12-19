import type { Note } from "@plaza/contracts";
import { useState } from "react";
import { NoteCard } from "./note-card";
import { NoteDialog } from "./note-dialog";
import { QuickAdd } from "./quick-add";
import { Button } from "../../components/ui/button";
import { Section } from "../../components/ui/card";
import { useNotes } from "./use-notes";

export function NotesPage() {
  const notes = useNotes();
  const [editing, setEditing] = useState<Note | null>(null);

  return (
    <div className="flex flex-col gap-4">
      <QuickAdd />

      <Section title="Your notes">
        {notes.isError ? (
          <div className="flex items-center gap-3">
            <p className="text-13 text-secondary">Notes did not load.</p>
            <Button variant="outline" onClick={() => void notes.refetch()}>
              Try again
            </Button>
          </div>
        ) : !notes.data ? (
          <p className="text-13 text-secondary" role="status">
            Loading…
          </p>
        ) : notes.data.length === 0 ? (
          <p className="text-13 text-secondary">No notes yet.</p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {notes.data.map((note) => (
              <NoteCard key={note.id} note={note} onEdit={() => setEditing(note)} />
            ))}
          </div>
        )}
      </Section>

      {editing && <NoteDialog key={editing.id} note={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
