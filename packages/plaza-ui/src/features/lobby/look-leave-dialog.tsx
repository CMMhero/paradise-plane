import { useState } from "react";
import { Button } from "../../components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";

/** Asked before a panel change throws away a look that is not saved. */
export function LookLeaveDialog({
  open,
  onStay,
  onDrop,
  onSave,
}: {
  open: boolean;
  onStay: () => void;
  onDrop: () => void;
  onSave: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onStay()}>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Save your new look?</DialogTitle>
          <DialogDescription>You changed your look but did not save it yet.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="ghost" className="pointer-coarse:min-h-11" disabled={busy} onClick={onStay}>
            Keep editing
          </Button>
          <Button variant="destructive" className="pointer-coarse:min-h-11" disabled={busy} onClick={onDrop}>
            Drop changes
          </Button>
          <Button
            className="pointer-coarse:min-h-11"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              void onSave().finally(() => setBusy(false));
            }}
          >
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
