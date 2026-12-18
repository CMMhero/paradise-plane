import type { Note, Reminder } from "@plaza/contracts";
import { NotebookPen } from "lucide-react";
import { useMemo, useState } from "react";
import { NoteCard, ReminderChip } from "./note-card";
import { NoteDialog } from "./note-dialog";
import { QuickAdd } from "./quick-add";
import { Button } from "../../components/ui/button";
import { useNotes, useReminders } from "./use-notes";

export function NotesPage() {
  const notes = useNotes();
  const reminders = useReminders();
  const [editing, setEditing] = useState<Note | null>(null);

  const byNote = useMemo(() => {
    const map = new Map<string, Reminder[]>();
    for (const reminder of reminders.data ?? []) {
      if (reminder.note_id) map.set(reminder.note_id, [...(map.get(reminder.note_id) ?? []), reminder]);
    }
    return map;
  }, [reminders.data]);
  const loose = (reminders.data ?? []).filter((reminder) => !reminder.note_id);

  return (
    <section className="flex flex-col gap-6">
      <header className="flex items-start gap-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent-primary/10 text-accent-primary">
          <NotebookPen className="size-5" aria-hidden />
        </span>
        <div className="flex flex-col gap-1">
          <h1 className="text-24 font-semibold tracking-tight">Notes</h1>
          <p className="text-secondary">Private notes, and reminders written the way you talk.</p>
        </div>
      </header>

      <QuickAdd />

      {loose.length > 0 && (
        <section aria-labelledby="loose-heading" className="flex flex-col gap-2">
          <h2 id="loose-heading" className="text-14 font-semibold">
            Reminders
          </h2>
          <ul className="flex flex-col gap-2">
            {loose.map((reminder) => (
              <li
                key={reminder.id}
                className="flex flex-wrap items-center gap-2 rounded-xl border bg-layer-1 px-4 py-2 text-14"
              >
                <span className="font-medium break-words">{reminder.title}</span>
                {reminder.item && <span className="text-secondary">{reminder.item.ref}</span>}
                <span className="ml-auto">
                  <ReminderChip reminder={reminder} />
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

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
              <NoteCard
                key={note.id}
                note={note}
                reminders={byNote.get(note.id) ?? []}
                onEdit={() => setEditing(note)}
              />
            ))}
          </div>
        )}
      </section>

      {editing && <NoteDialog key={editing.id} note={editing} onClose={() => setEditing(null)} />}
    </section>
  );
}
