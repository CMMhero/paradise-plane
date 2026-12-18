import { formatRupiah } from "@plaza/contracts";
import { Link } from "react-router";
import { usePlazaLocation } from "../../plaza-context";
import { PaymentBadge } from "./status-badge";
import { useOutstanding } from "./use-pesan-bareng";

/** What I still owe, and what others still owe me as payee. Hidden when both are empty. */
export function OutstandingCard() {
  const { href } = usePlazaLocation();
  const outstanding = useOutstanding();
  const owe = outstanding.data?.owe ?? [];
  const collect = outstanding.data?.collect ?? [];
  if (outstanding.isError) return <p className="text-14 text-secondary">Your unpaid orders did not load.</p>;
  if (owe.length === 0 && collect.length === 0) return null;

  return (
    <section aria-labelledby="outstanding-heading" className="flex flex-col gap-3 rounded-xl border bg-layer-1 p-4">
      <h2 id="outstanding-heading" className="text-14 font-semibold">
        Belum lunas
      </h2>
      {owe.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-12 font-medium text-secondary">You owe</h3>
          <ul className="flex flex-col gap-2">
            {owe.map((row) => (
              <li key={row.order_id} className="flex flex-wrap items-start gap-x-3 gap-y-1 text-14">
                <div className="flex min-w-0 flex-1 flex-col">
                  <Link
                    to={href(`/pesan-bareng/${row.order_id}`)}
                    className="font-medium break-words text-accent-primary hover:underline"
                  >
                    {row.place_name}
                  </Link>
                  <span className="text-secondary">Pay {row.payee.name}</span>
                  {row.payment_info && (
                    <span className="text-12 break-words whitespace-pre-line text-secondary">{row.payment_info}</span>
                  )}
                </div>
                <PaymentBadge state={row.state} />
                <strong className="tabular-nums">{formatRupiah(row.amount)}</strong>
              </li>
            ))}
          </ul>
        </div>
      )}
      {collect.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-12 font-medium text-secondary">Owed to you</h3>
          <ul className="flex flex-col gap-2">
            {collect.map((row) => (
              <li
                key={`${row.order_id}-${row.person.sub}`}
                className="flex flex-wrap items-center gap-x-3 gap-y-1 text-14"
              >
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="font-medium break-words">{row.person.name}</span>
                  <Link
                    to={href(`/pesan-bareng/${row.order_id}`)}
                    className="text-12 break-words text-accent-primary hover:underline"
                  >
                    {row.place_name}
                  </Link>
                </div>
                <PaymentBadge state={row.state} />
                <strong className="tabular-nums">{formatRupiah(row.amount)}</strong>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
