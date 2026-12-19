import { Plus } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { fieldClass, WorkItemSelect } from "../common/work-item-select";
import { useOpenItems } from "../common/use-open-items";
import { useCreateNote } from "./use-notes";
import { ApiError } from "../common/http";
import { notesErrorText } from "./notes-api";

const errorText = (error: unknown) => notesErrorText(error instanceof ApiError ? error.code : null);

/** One line that becomes a note, optionally linked to a work item. */
export function QuickAdd() {
  const id = useId();
  const items = useOpenItems();
  const createNote = useCreateNote();
  const [text, setText] = useState("");
  const [issueId, setIssueId] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const trimmed = text.trim();

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!trimmed || busy) return;
    setBusy(true);
    setMessage(null);
    try {
      await createNote.mutateAsync({ title: trimmed, issue_id: issueId || null });
      setText("");
    } catch (error) {
      setMessage(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="p-0 sm:p-0">
      <form onSubmit={submit} className="flex flex-col gap-3 p-4 sm:p-5" aria-label="New note">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-text`} className="text-13 font-medium">
            New note
          </label>
          <div className="flex gap-2">
            <input
              id={`${id}-text`}
              type="text"
              value={text}
              maxLength={200}
              onChange={(event) => setText(event.target.value)}
              autoComplete="off"
              className={fieldClass}
            />
            <Button type="submit" disabled={!trimmed || busy}>
              <Plus />
              Add
            </Button>
          </div>
        </div>
        <div className="grid gap-3">
          <WorkItemSelect
            id={`${id}-item`}
            label="Work item (optional)"
            items={items.data}
            value={issueId}
            onChange={setIssueId}
            noneLabel="None"
          />
        </div>
        {message && (
          <p className="text-13 text-danger-primary" role="alert">
            {message}
          </p>
        )}
      </form>
    </Card>
  );
}
