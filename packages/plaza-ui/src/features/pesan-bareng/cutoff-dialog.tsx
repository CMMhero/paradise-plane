import type { OrderDetail } from "@plaza/contracts";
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
import { ApiError } from "../common/http";
import * as api from "./api";
import { CutoffField } from "./cutoff-field";
import { addMinutesInput, fromJakartaInput } from "./jakarta";
import { useOrderAction } from "./use-pesan-bareng";

/** Move the cutoff later while the order is open ("extend"), or give a closed order a new cutoff ("reopen"). */
export function CutoffDialog({
  order,
  mode,
  onClose,
}: {
  order: OrderDetail;
  mode: "extend" | "reopen";
  onClose: () => void;
}) {
  const id = useId();
  const extend = useOrderAction(order.id, (cutoff: string) => api.patchOrder(order.id, { cutoff_at: cutoff }));
  const reopen = useOrderAction(order.id, (cutoff: string) => api.reopenOrder(order.id, { cutoff_at: cutoff }));
  const action = mode === "extend" ? extend : reopen;
  const [value, setValue] = useState(() =>
    addMinutesInput(mode === "extend" ? new Date(Math.max(Date.parse(order.cutoff_at), Date.now())) : new Date(), 30),
  );
  const [error, setError] = useState<string | null>(null);
  const iso = fromJakartaInput(value);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!iso || action.isPending) return;
    setError(null);
    try {
      await action.mutateAsync(iso);
      onClose();
    } catch (failure) {
      setError(api.pesanBarengErrorText(failure instanceof ApiError ? failure.code : null));
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{mode === "extend" ? "Extend the cutoff" : "Reopen the order"}</DialogTitle>
          <DialogDescription>
            {mode === "extend"
              ? "Pick a later cutoff. The chips add time to the current one."
              : "Pick a new cutoff in the future. People can add items again until then."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="flex flex-col gap-3" aria-describedby={id}>
          <CutoffField
            label="New cutoff (WIB)"
            value={value}
            onChange={setValue}
            getBase={() =>
              mode === "extend" ? new Date(Math.max(Date.parse(order.cutoff_at), Date.now())) : new Date()
            }
          />
          <p id={id} className="min-h-5 text-14 text-danger-primary" role="alert">
            {error ?? (iso === null ? "Enter a valid date and time." : null)}
          </p>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!iso || action.isPending}>
              {mode === "extend" ? "Extend" : "Reopen"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
