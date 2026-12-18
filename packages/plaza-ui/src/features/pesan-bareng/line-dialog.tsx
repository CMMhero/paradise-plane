import type { OrderLine } from "@plaza/contracts";
import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../../components/ui/dialog";
import { ApiError } from "../common/http";
import * as api from "./api";
import { draftOf, LineForm } from "./line-form";
import { useOrderAction } from "./use-pesan-bareng";

export function LineDialog({ orderId, line, onClose }: { orderId: string; line: OrderLine; onClose: () => void }) {
  const update = useOrderAction(orderId, (input: Parameters<typeof api.updateLine>[2]) =>
    api.updateLine(orderId, line.id, input),
  );
  const [error, setError] = useState<string | null>(null);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit item</DialogTitle>
          <DialogDescription>Only you can change your items, and only before the cutoff.</DialogDescription>
        </DialogHeader>
        <LineForm
          initial={draftOf(line)}
          submitLabel="Save"
          disabled={update.isPending}
          error={error}
          onCancel={onClose}
          onSubmit={async (input) => {
            setError(null);
            try {
              await update.mutateAsync(input);
              onClose();
            } catch (failure) {
              setError(api.pesanBarengErrorText(failure instanceof ApiError ? failure.code : null));
            }
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
