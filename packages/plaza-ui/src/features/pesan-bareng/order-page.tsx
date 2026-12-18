import { formatRupiah, type OrderDetail } from "@plaza/contracts";
import { ArrowLeft, ExternalLink, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router";
import { Button } from "../../components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";
import { useMe } from "../../hooks/use-me";
import { usePlazaLocation } from "../../plaza-context";
import { ApiError } from "../common/http";
import { describeDue } from "../common/time";
import * as api from "./api";
import { CutoffDialog } from "./cutoff-dialog";
import { groupLines } from "./group-lines";
import { describeCountdown, effectiveStatus } from "./jakarta";
import { LineDialog } from "./line-dialog";
import { LineForm } from "./line-form";
import { OrderDialog } from "./order-dialog";
import { PaymentsSection } from "./payments-section";
import { ShareText } from "./share-text";
import { StatusBadge } from "./status-badge";
import { useNow } from "../common/use-now";
import { useOrder, useOrderAction } from "./use-pesan-bareng";

type Overlay = "edit" | "extend" | "reopen" | "cancel" | null;

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-12 text-secondary">{label}</dt>
      <dd className="text-14 break-words">{children}</dd>
    </div>
  );
}

function CancelDialog({
  onConfirm,
  onClose,
  pending,
}: {
  onConfirm: () => void;
  onClose: () => void;
  pending: boolean;
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cancel this order?</DialogTitle>
          <DialogDescription>
            Nobody can add items or pay any more, and everyone who joined sees it as cancelled. This cannot be undone.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Keep the order
          </Button>
          <Button variant="destructive" disabled={pending} onClick={onConfirm}>
            Cancel the order
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function PesanBarengOrderPage() {
  const { id = "" } = useParams();
  const now = useNow(15_000);
  const me = useMe();
  const query = useOrder(id);

  if (query.isError) {
    const gone = query.error instanceof ApiError && (query.error.status === 404 || query.error.status === 403);
    return (
      <section className="flex flex-col gap-3">
        <BackLink />
        <p className="text-14 text-secondary">
          {gone ? "That order does not exist, or you cannot see it." : "The order did not load."}
        </p>
        {!gone && (
          <div>
            <Button variant="outline" onClick={() => void query.refetch()}>
              Try again
            </Button>
          </div>
        )}
      </section>
    );
  }
  if (!query.data) {
    return (
      <section className="flex flex-col gap-3">
        <BackLink />
        <p className="text-14 text-secondary" role="status">
          Loading the order…
        </p>
      </section>
    );
  }
  return <OrderView order={query.data} mySub={me.data?.sub} now={now} />;
}

function BackLink() {
  const { href } = usePlazaLocation();
  return (
    <Link
      to={href("/pesan-bareng")}
      className="inline-flex w-fit items-center gap-1 text-14 text-accent-primary hover:underline"
    >
      <ArrowLeft className="size-4" aria-hidden />
      All orders
    </Link>
  );
}

function OrderView({ order, mySub, now }: { order: OrderDetail; mySub: string | undefined; now: Date }) {
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [editing, setEditing] = useState<OrderDetail["lines"][number] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [lineError, setLineError] = useState<string | null>(null);
  const run = useOrderAction(order.id, (fn: () => Promise<OrderDetail | undefined>) => fn());
  const status = effectiveStatus(order.status, order.cutoff_at, now);
  const cutoff = new Date(order.cutoff_at);
  const isOpen = status === "open";
  const isClosed = status === "closed";
  const groups = groupLines(order, mySub);
  const { me } = order;

  const errorOf = (failure: unknown) => api.pesanBarengErrorText(failure instanceof ApiError ? failure.code : null);

  function act(fn: () => Promise<unknown>, after?: () => void) {
    setMessage(null);
    run.mutate(fn as () => Promise<OrderDetail | undefined>, {
      onSuccess: after,
      onError: (failure) => setMessage(errorOf(failure)),
    });
  }

  return (
    <section className="flex flex-col gap-6">
      <BackLink />
      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="min-w-0 text-24 font-semibold tracking-tight break-words">{order.place_name}</h1>
          <StatusBadge status={status} />
        </div>
        {isOpen && (
          <p className="text-14 font-medium text-accent-primary" role="timer">
            {describeCountdown(cutoff.getTime() - now.getTime())}
          </p>
        )}
        <dl className="grid gap-3 rounded-xl border bg-layer-1 p-4 sm:grid-cols-2">
          <Detail label="Opened by">{order.opener.name}</Detail>
          <Detail label={isOpen ? "Cutoff" : "Cutoff was"}>{describeDue(cutoff, now)} WIB</Detail>
          <Detail label="Pay to">{order.payee.name}</Detail>
          <Detail label="Fees">
            Delivery {formatRupiah(order.delivery_fee)}, service {formatRupiah(order.service_fee)}; split{" "}
            {order.fee_split === "equal" ? "equally per person" : "in proportion to subtotal"}
          </Detail>
          {order.note && <Detail label="Note">{order.note}</Detail>}
          {order.menu_url && (
            <Detail label="Menu">
              <a
                href={order.menu_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-accent-primary hover:underline"
              >
                Open the menu
                <ExternalLink className="size-3.5" aria-hidden />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            </Detail>
          )}
          {order.payment_info && (
            <Detail label="Payment info">
              <span className="whitespace-pre-line">{order.payment_info}</span>
            </Detail>
          )}
        </dl>
      </header>

      <div className="min-h-5 text-14 text-danger-primary" role="alert">
        {message}
      </div>

      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Order actions">
        {!me.joined && isOpen && (
          <Button disabled={run.isPending} onClick={() => act(() => api.joinOrder(order.id))}>
            Join this order
          </Button>
        )}
        {me.joined && !me.is_opener && isOpen && (
          <Button
            variant="outline"
            disabled={run.isPending}
            onClick={() => {
              if (window.confirm("Leave this order? Your items are removed.")) act(() => api.leaveOrder(order.id));
            }}
          >
            Leave
          </Button>
        )}
        {me.is_opener && isOpen && (
          <>
            <Button variant="outline" disabled={run.isPending} onClick={() => act(() => api.closeOrder(order.id))}>
              Close now
            </Button>
            <Button variant="outline" disabled={run.isPending} onClick={() => setOverlay("extend")}>
              Extend cutoff
            </Button>
          </>
        )}
        {me.is_opener && order.status !== "cancelled" && isClosed && (
          <Button variant="outline" disabled={run.isPending} onClick={() => setOverlay("reopen")}>
            Reopen
          </Button>
        )}
        {me.can_manage && me.is_opener && isOpen && (
          <Button variant="outline" disabled={run.isPending} onClick={() => setOverlay("edit")}>
            <Pencil aria-hidden />
            Edit details
          </Button>
        )}
        {me.can_cancel && order.status !== "cancelled" && (
          <Button variant="destructive" disabled={run.isPending} onClick={() => setOverlay("cancel")}>
            Cancel order
          </Button>
        )}
      </div>

      {me.can_order && (
        <section aria-labelledby="add-heading" className="flex flex-col gap-3 rounded-xl border bg-layer-1 p-4">
          <h2 id="add-heading" className="text-14 font-semibold">
            Add an item
          </h2>
          <LineForm
            key={order.lines.length}
            submitLabel="Add item"
            error={lineError}
            disabled={run.isPending}
            onSubmit={async (input) => {
              setLineError(null);
              await run
                .mutateAsync(() => api.addLine(order.id, input))
                .catch((failure: unknown) => setLineError(errorOf(failure)));
            }}
          />
        </section>
      )}

      <section aria-labelledby="who-heading" className="flex flex-col gap-3">
        <h2 id="who-heading" className="text-14 font-semibold">
          Who ordered what
        </h2>
        {groups.length === 0 ? (
          <p className="text-14 text-secondary">Nobody has joined yet.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {groups.map(({ participant: p, lines }) => {
              const mine = p.sub === mySub;
              return (
                <li key={p.sub} className="flex flex-col gap-2 rounded-xl border bg-layer-1 p-4">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <h3 className="min-w-0 flex-1 text-14 font-semibold break-words">
                      {mine ? `${p.name} (you)` : p.name}
                    </h3>
                    <span className="text-14 text-secondary">Subtotal {formatRupiah(p.subtotal)}</span>
                  </div>
                  {lines.length === 0 ? (
                    <p className="text-14 text-secondary">No items yet.</p>
                  ) : (
                    <ul className="flex flex-col divide-y divide-subtle">
                      {lines.map((line) => (
                        <li key={line.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1.5 text-14">
                          <span className="min-w-0 flex-1 break-words">
                            {line.qty} × {line.item_name}
                            {line.note && <span className="text-secondary"> ({line.note})</span>}
                          </span>
                          <span className="text-secondary tabular-nums">
                            {line.qty} × {formatRupiah(line.unit_price)}
                          </span>
                          <strong className="tabular-nums">{formatRupiah(line.line_total)}</strong>
                          {mine && me.can_order && (
                            <span className="flex gap-1">
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                aria-label={`Edit ${line.item_name}`}
                                onClick={() => setEditing(line)}
                              >
                                <Pencil />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                aria-label={`Remove ${line.item_name}`}
                                disabled={run.isPending}
                                onClick={() => act(() => api.removeLine(order.id, line.id))}
                              >
                                <Trash2 />
                              </Button>
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                  {p.total !== null && (
                    <p className="flex flex-wrap gap-x-4 text-14">
                      <span className="text-secondary">Fee share {formatRupiah(p.fee_share ?? 0)}</span>
                      <strong>To pay {formatRupiah(p.total)}</strong>
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {order.totals ? (
        <section aria-labelledby="totals-heading" className="flex flex-col gap-2 rounded-xl border bg-layer-1 p-4">
          <h2 id="totals-heading" className="text-14 font-semibold">
            Totals
          </h2>
          <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1 text-14">
            <dt className="text-secondary">Items</dt>
            <dd className="text-right tabular-nums">{formatRupiah(order.totals.items)}</dd>
            <dt className="text-secondary">Fees</dt>
            <dd className="text-right tabular-nums">{formatRupiah(order.totals.fees)}</dd>
            <dt className="font-semibold">Total to pay the restaurant</dt>
            <dd className="text-right font-semibold tabular-nums">{formatRupiah(order.totals.grand)}</dd>
          </dl>
        </section>
      ) : (
        <p className="text-14 text-secondary">
          Items so far: <strong className="text-primary">{formatRupiah(order.items_total)}</strong>. Fees are split once
          the order closes.
        </p>
      )}

      {order.totals && order.status === "closed" && (
        <>
          <ShareText orderId={order.id} />
          <PaymentsSection order={order} mySub={mySub} busy={run.isPending} act={(fn) => act(fn)} />
        </>
      )}

      {overlay === "edit" && <OrderDialog order={order} onClose={() => setOverlay(null)} />}
      {(overlay === "extend" || overlay === "reopen") && (
        <CutoffDialog order={order} mode={overlay} onClose={() => setOverlay(null)} />
      )}
      {overlay === "cancel" && (
        <CancelDialog
          pending={run.isPending}
          onClose={() => setOverlay(null)}
          onConfirm={() => {
            setOverlay(null);
            act(() => api.cancelOrder(order.id));
          }}
        />
      )}
      {editing && <LineDialog orderId={order.id} line={editing} onClose={() => setEditing(null)} />}
    </section>
  );
}
