import type { Note, Reminder } from "@plaza/contracts";
import { AlarmClock, Link2, Pencil, Trash2, X } from "lucide-react";
import { Button } from "../../components/ui/button";
import { useDeleteNote, useDeleteReminder } from "./use-notes";
import { describeDue } from "../common/time";
import { MarkdownView } from "./markdown-view";

export function ReminderChip({ reminder }: { reminder: Reminder }) {
  const cancel = useDeleteReminder();
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-accent-primary/10 py-0.5 pr-0.5 pl-2.5 text-12 font-medium text-accent-primary">
      <AlarmClock className="size-3" aria-hidden />
      {describeDue(new Date(reminder.due_at), new Date())}
      <Button
        variant="ghost"
        size="icon-xs"
        className="rounded-full"
        aria-label={`Cancel the reminder for ${describeDue(new Date(reminder.due_at), new Date())}`}
        disabled={cancel.isPending}
        onClick={() => cancel.mutate(reminder.id)}
      >
        <X />
      </Button>
    </span>
  );
}

export function NoteCard({ note, reminders, onEdit }: { note: Note; reminders: Reminder[]; onEdit: () => void }) {
  const remove = useDeleteNote();
  return (
    <article className="flex flex-col gap-2 rounded-xl border bg-layer-1 p-4" aria-labelledby={`note-${note.id}`}>
      <div className="flex items-start gap-2">
        <h3 id={`note-${note.id}`} className="min-w-0 flex-1 font-semibold break-words">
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
            if (window.confirm(`Delete "${note.title}"?${reminders.length ? " Its reminders go too." : ""}`))
              remove.mutate(note.id);
          }}
        >
          <Trash2 />
        </Button>
      </div>
      <MarkdownView source={note.body} />
      {(note.item || reminders.length > 0) && (
        <div className="flex flex-wrap items-center gap-2">
          {note.item && (
            <span className="inline-flex items-center gap-1 rounded-full bg-layer-2 px-2.5 py-0.5 text-12 font-medium">
              <Link2 className="size-3" aria-hidden />
              {note.item.ref}
            </span>
          )}
          {reminders.map((reminder) => (
            <ReminderChip key={reminder.id} reminder={reminder} />
          ))}
        </div>
      )}
    </article>
  );
}
