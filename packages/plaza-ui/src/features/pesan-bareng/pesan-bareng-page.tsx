import type { OrderListView } from "@plaza/contracts";
import { Plus, UtensilsCrossed } from "lucide-react";
import { useState } from "react";
import { Button } from "../../components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import { OrderDialog } from "./order-dialog";
import { OrderRow } from "./order-row";
import { OutstandingCard } from "./outstanding-card";
import { useNow } from "../common/use-now";
import { useOrders } from "./use-pesan-bareng";

const TABS: { view: OrderListView; label: string; empty: string }[] = [
  { view: "open", label: "Terbuka", empty: "No open orders right now. Open one and your colleagues can join." },
  { view: "mine", label: "Pesanan saya", empty: "You have not opened or joined any orders yet." },
  { view: "history", label: "Riwayat", empty: "Nothing in the history yet." },
];

function OrderList({ view, empty }: { view: OrderListView; empty: string }) {
  const orders = useOrders(view);
  const now = useNow(30_000);
  if (orders.isError) {
    return (
      <div className="flex items-center gap-3">
        <p className="text-14 text-secondary">Orders did not load.</p>
        <Button variant="outline" onClick={() => void orders.refetch()}>
          Try again
        </Button>
      </div>
    );
  }
  if (!orders.data) {
    return (
      <p className="text-14 text-secondary" role="status">
        Loading orders…
      </p>
    );
  }
  if (orders.data.length === 0) return <p className="text-14 text-secondary">{empty}</p>;
  return (
    <ul className="flex flex-col gap-2">
      {orders.data.map((order) => (
        <OrderRow key={order.id} order={order} now={now} />
      ))}
    </ul>
  );
}

export function PesanBarengPage() {
  const [opening, setOpening] = useState(false);
  return (
    <section className="flex flex-col gap-6">
      <header className="flex flex-wrap items-start gap-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent-primary/10 text-accent-primary">
          <UtensilsCrossed className="size-5" aria-hidden />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h1 className="text-24 font-semibold tracking-tight">Pesan Bareng</h1>
          <p className="text-secondary">
            Order food and drinks together. One cutoff, one total, everyone knows what they owe.
          </p>
        </div>
        <Button onClick={() => setOpening(true)}>
          <Plus aria-hidden />
          Open an order
        </Button>
      </header>

      <OutstandingCard />

      <Tabs defaultValue="open">
        <TabsList aria-label="Orders">
          {TABS.map((tab) => (
            <TabsTrigger key={tab.view} value={tab.view}>
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>
        {TABS.map((tab) => (
          <TabsContent key={tab.view} value={tab.view}>
            <OrderList view={tab.view} empty={tab.empty} />
          </TabsContent>
        ))}
      </Tabs>

      {opening && <OrderDialog onClose={() => setOpening(false)} />}
    </section>
  );
}
