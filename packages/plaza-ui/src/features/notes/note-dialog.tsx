import { NOTE_BODY_MAX, NOTE_TITLE_MAX, type Note } from "@plaza/contracts";
import { useId, useState } from "react";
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
import { useUpdateNote } from "./use-notes";
import { ApiError } from "../common/http";
import { notesErrorText } from "./notes-api";

/** Edit a note's text and work item. */
export function NoteDialog({ note, onClose }: { note: Note; onClose: () => void }) {
  const id = useId();
  const items = useOpenItems();
  const update = useUpdateNote();
  const [title, setTitle] = useState(note.title);
  const [body, setBody] = useState(note.body);
  const [issueId, setIssueId] = useState(note.item?.id ?? "");
  const [error, setError] = useState<string | null>(null);

  const canSave = title.trim().length > 0 && !update.isPending;

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave) return;
    setError(null);
    try {
      await update.mutateAsync({ id: note.id, input: { title, body, issue_id: issueId || null } });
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
