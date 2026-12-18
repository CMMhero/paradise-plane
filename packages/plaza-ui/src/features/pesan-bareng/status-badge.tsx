import type { OrderStatus, PaymentState } from "@plaza/contracts";
import { cn } from "../../lib/utils";

const base = "inline-flex items-center rounded-full px-2.5 py-0.5 text-12 font-medium whitespace-nowrap";

const ORDER_STYLE: Record<OrderStatus, { label: string; className: string }> = {
  open: { label: "Open", className: "bg-accent-primary/10 text-accent-primary" },
  closed: { label: "Closed", className: "bg-layer-2 text-secondary" },
  cancelled: { label: "Cancelled", className: "bg-danger-primary/10 text-danger-primary" },
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  const style = ORDER_STYLE[status];
  return <span className={cn(base, style.className)}>{style.label}</span>;
}

const PAYMENT_STYLE: Record<PaymentState, { label: string; className: string }> = {
  unpaid: { label: "Not paid", className: "bg-warning-primary/10 text-warning-primary" },
  claimed: { label: "Marked as paid", className: "bg-accent-primary/10 text-accent-primary" },
  confirmed: { label: "Confirmed", className: "bg-success-primary/10 text-success-primary" },
};

export function PaymentBadge({ state }: { state: PaymentState }) {
  const style = PAYMENT_STYLE[state];
  return <span className={cn(base, style.className)}>{style.label}</span>;
}
