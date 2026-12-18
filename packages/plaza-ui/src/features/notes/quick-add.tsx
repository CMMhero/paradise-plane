import { extractReminder } from "@plaza/contracts";
import { Plus } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { Button } from "../../components/ui/button";
import { fieldClass, WorkItemSelect } from "../common/work-item-select";
import { useOpenItems } from "../common/use-open-items";
import { useCreateNote, useCreateReminder } from "./use-notes";
import { ApiError } from "../common/http";
import { notesErrorText } from "./notes-api";
import { fullDue, relativeDay } from "../common/time";

const errorText = (error: unknown) => notesErrorText(error instanceof ApiError ? error.code : null);

/**
 * One line that becomes a note, with a reminder when the words carry a time ("besok 9",
 * "tomorrow 9am", "jumat jam 14.30", "in 2 hours"). What the app understood is shown before saving.
 */
export function QuickAdd() {
  const id = useId();
  const items = useOpenItems();
  const createNote = useCreateNote();
  const createReminder = useCreateReminder();
  const [text, setText] = useState("");
  const [issueId, setIssueId] = useState("");
  const [reminderOnly, setReminderOnly] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const trimmed = text.trim();
  const read = trimmed ? extractReminder(trimmed, new Date()) : null;
  const when = read?.ok ? read : null;
  const title = when ? when.title || "" : trimmed;
  const needsWords = Boolean(when && !when.title);

  const preview: ReactNode = !trimmed ? (
    "Try: Follow up PO flens besok 9"
  ) : when ? (
    needsWords ? (
      "Add what to remember, for example: Call Pak Hendra besok 9"
    ) : (
      <>
        Reminder "{when.title}" · <strong className="text-primary">{fullDue(when.due)}</strong>
        {relativeDay(when.due, new Date()) ? ` (${relativeDay(when.due, new Date())})` : ""}
      </>
    )
  ) : read && !read.ok && read.reason === "past" ? (
    "That time has already passed, so there is no reminder. It will be saved as a plain note."
  ) : (
    "No time found. It will be saved as a plain note."
  );

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!trimmed || needsWords || busy) return;
    setBusy(true);
    setMessage(null);
    try {
      if (when && reminderOnly) {
        await createReminder.mutateAsync({ title, due_at: when.due.toISOString(), issue_id: issueId || null });
      } else {
        const note = await createNote.mutateAsync({ title, issue_id: issueId || null });
        if (when) {
          try {
            await createReminder.mutateAsync({ title, due_at: when.due.toISOString(), note_id: note.id });
          } catch (error) {
            setMessage(`The note is saved, but the reminder was not. ${errorText(error)}`);
            setText("");
            return;
          }
        }
      }
      setText("");
    } catch (error) {
      setMessage(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-xl border bg-layer-1 p-5" aria-label="New note">
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-text`} className="text-14 font-medium">
          New note or reminder
        </label>
        <div className="flex gap-2">
          <input
            id={`${id}-text`}
            type="text"
            value={text}
            maxLength={200}
            onChange={(event) => setText(event.target.value)}
            aria-describedby={`${id}-preview`}
            autoComplete="off"
            className={fieldClass}
          />
          <Button type="submit" disabled={!trimmed || needsWords || busy}>
            <Plus />
            Add
          </Button>
        </div>
        <p id={`${id}-preview`} className="min-h-5 text-14 text-secondary" aria-live="polite">
          {preview}
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        <WorkItemSelect
          id={`${id}-item`}
          label="Link a work item (optional)"
          items={items.data}
          value={issueId}
          onChange={setIssueId}
          noneLabel="None"
        />
        {when && (
          <label className="flex items-center gap-2 pb-2 text-14">
            <input
              type="checkbox"
              checked={reminderOnly}
              onChange={(event) => setReminderOnly(event.target.checked)}
              className="size-4 accent-accent-primary"
            />
            Reminder only, no note
          </label>
        )}
      </div>
      <p className="min-h-5 text-14 text-danger-primary" role="alert">
        {message}
      </p>
    </form>
  );
}
