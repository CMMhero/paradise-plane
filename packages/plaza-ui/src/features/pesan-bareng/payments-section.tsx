import { formatRupiah, type OrderDetail } from "@plaza/contracts";
import { Button } from "../../components/ui/button";
import * as api from "./api";
import { PaymentBadge } from "./status-badge";

/**
 * Who owes what after the close. Everyone sees the list. Each person marks their own payment; the payee
 * or the opener confirms it. `act` runs one write and shows its error.
 */
export function PaymentsSection({
  order,
  mySub,
  busy,
  act,
}: {
  order: OrderDetail;
  mySub: string | undefined;
  busy: boolean;
  act: (run: () => Promise<unknown>) => void;
}) {
  const rows = order.participants.filter((p) => p.payment !== null);
  const canConfirm = order.me.is_payee || order.me.is_opener;
  const open = rows.filter((p) => p.payment !== "confirmed");
  const outstanding = open.reduce((sum, p) => sum + (p.total ?? 0), 0);
  return (
    <section aria-labelledby="payments-heading" className="flex flex-col gap-3 rounded-xl border bg-layer-1 p-4">
      <h2 id="payments-heading" className="text-14 font-semibold">
        Payments
      </h2>
      <p className="text-14 text-secondary">
        Pay <strong className="text-primary">{order.payee.name}</strong>.{" "}
        {open.length === 0
          ? "Everyone has paid."
          : `${open.length} still to settle, ${formatRupiah(outstanding)} in total.`}
      </p>
      {rows.length === 0 ? (
        <p className="text-14 text-secondary">Nobody owes anything on this order.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-subtle">
          {rows.map((p) => {
            const mine = p.sub === mySub;
            return (
              <li key={p.sub} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2 text-14">
                <span className="min-w-0 flex-1 font-medium break-words">{mine ? `${p.name} (you)` : p.name}</span>
                <strong className="tabular-nums">{formatRupiah(p.total ?? 0)}</strong>
                <PaymentBadge state={p.payment!} />
                <span className="flex gap-2">
                  {mine && p.payment === "unpaid" && (
                    <Button size="sm" disabled={busy} onClick={() => act(() => api.markPaid(order.id))}>
                      I paid
                    </Button>
                  )}
                  {mine && p.payment === "claimed" && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => act(() => api.unmarkPaid(order.id))}
                    >
                      Undo
                    </Button>
                  )}
                  {canConfirm && !mine && p.payment !== "confirmed" && (
                    <Button
                      size="sm"
                      variant={p.payment === "claimed" ? "default" : "outline"}
                      disabled={busy}
                      aria-label={`Confirm payment from ${p.name}`}
                      onClick={() => act(() => api.confirmPayment(order.id, p.sub))}
                    >
                      Confirm
                    </Button>
                  )}
                  {canConfirm && !mine && p.payment === "confirmed" && (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      aria-label={`Undo the confirmation for ${p.name}`}
                      onClick={() => act(() => api.undoConfirmation(order.id, p.sub))}
                    >
                      Undo confirm
                    </Button>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
