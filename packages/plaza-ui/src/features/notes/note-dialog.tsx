import { NOTE_BODY_MAX, NOTE_TITLE_MAX, parseWhen, type Note } from "@plaza/contracts";
import { useId, useState, type ReactNode } from "react";
import { Button } from "../../components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";
import { fieldClass, WorkItemSelect } from "../common/work-item-select";
import { useOpenItems } from "../common/use-open-items";
import { useCreateReminder, useUpdateNote } from "./use-notes";
import { ApiError } from "../common/http";
import { notesErrorText } from "./notes-api";
import { fullDue, relativeDay } from "../common/time";

/** Edit a note's text and work item, and optionally add a reminder to it in words. */
export function NoteDialog({ note, onClose }: { note: Note; onClose: () => void }) {
  const id = useId();
  const items = useOpenItems();
  const update = useUpdateNote();
  const createReminder = useCreateReminder();
  const [title, setTitle] = useState(note.title);
  const [body, setBody] = useState(note.body);
  const [issueId, setIssueId] = useState(note.item?.id ?? "");
  const [when, setWhen] = useState("");
  const [error, setError] = useState<string | null>(null);

  const parsed = when.trim() ? parseWhen(when, new Date()) : null;
  const whenText: ReactNode = !parsed ? (
    "Optional. For example: besok 9, jumat jam 14.30, in 2 hours"
  ) : parsed.ok ? (
    <>
      Reminder · <strong className="text-primary">{fullDue(parsed.due)}</strong>
      {relativeDay(parsed.due, new Date()) ? ` (${relativeDay(parsed.due, new Date())})` : ""}
    </>
  ) : parsed.reason === "past" ? (
    "That time has already passed."
  ) : (
    "Not a time I understand. Try: besok 9, tomorrow 9am, senin, in 2 hours"
  );
  const canSave = title.trim().length > 0 && !(parsed && !parsed.ok) && !update.isPending;

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave) return;
    setError(null);
    try {
      await update.mutateAsync({ id: note.id, input: { title, body, issue_id: issueId || null } });
      if (parsed?.ok) {
        await createReminder.mutateAsync({ title: title.trim(), due_at: parsed.due.toISOString(), note_id: note.id });
      }
      onClose();
    } catch (failure) {
      setError(notesErrorText(failure instanceof ApiError ? failure.code : null));
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit note</DialogTitle>
          <DialogDescription>Notes are private. You can use Markdown.</DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${id}-title`} className="text-14 font-medium">
              Title
            </label>
            <input
              id={`${id}-title`}
              value={title}
              maxLength={NOTE_TITLE_MAX}
              onChange={(event) => setTitle(event.target.value)}
              className={fieldClass}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${id}-body`} className="text-14 font-medium">
              Note
            </label>
            <textarea
              id={`${id}-body`}
              value={body}
              rows={7}
              maxLength={NOTE_BODY_MAX}
              onChange={(event) => setBody(event.target.value)}
              className="w-full rounded-lg border bg-surface-1 p-3 text-14 outline-none focus-visible:ring-3 focus-visible:ring-accent-strong/50"
            />
          </div>
          <WorkItemSelect
            id={`${id}-item`}
            label="Work item"
            items={items.data}
            value={issueId}
            onChange={setIssueId}
            noneLabel="None"
          />
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${id}-when`} className="text-14 font-medium">
              Remind me
            </label>
            <input
              id={`${id}-when`}
              value={when}
              onChange={(event) => setWhen(event.target.value)}
              aria-describedby={`${id}-when-text`}
              autoComplete="off"
              className={fieldClass}
            />
            <p id={`${id}-when-text`} className="text-14 text-secondary" aria-live="polite">
              {whenText}
            </p>
          </div>
          <p className="min-h-5 text-14 text-danger-primary" role="alert">
            {error}
          </p>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!canSave}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
