import { formatRupiah, type OrderListItem } from "@plaza/contracts";
import { Link } from "react-router";
import { usePlazaLocation } from "../../plaza-context";
import { describeDue } from "../common/time";
import { describeCountdown, effectiveStatus } from "./jakarta";
import { PaymentBadge, StatusBadge } from "./status-badge";

export function OrderRow({ order, now }: { order: OrderListItem; now: Date }) {
  const { href } = usePlazaLocation();
  const status = effectiveStatus(order.status, order.cutoff_at, now);
  const cutoff = new Date(order.cutoff_at);
  return (
    <li>
      <Link
        to={href(`/pesan-bareng/${order.id}`)}
        className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border bg-layer-1 px-4 py-3 text-14 hover:bg-layer-2 focus-visible:ring-3 focus-visible:ring-accent-strong/50 focus-visible:outline-none"
      >
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-semibold break-words">{order.place_name}</span>
            <StatusBadge status={status} />
            {order.joined && <span className="text-12 text-secondary">You joined</span>}
          </span>
          <span className="text-secondary">
            {order.opener.name} · {order.participant_count} {order.participant_count === 1 ? "person" : "people"}
          </span>
          <span className="text-12 text-secondary">
            {status === "open"
              ? `Until ${describeDue(cutoff, now)} · ${describeCountdown(cutoff.getTime() - now.getTime())}`
              : `Cutoff ${describeDue(cutoff, now)}`}
          </span>
        </div>
        {order.my_total !== null && (
          <span className="flex items-center gap-2">
            <strong className="tabular-nums">{formatRupiah(order.my_total)}</strong>
            {order.my_payment && <PaymentBadge state={order.my_payment} />}
          </span>
        )}
      </Link>
    </li>
  );
}
