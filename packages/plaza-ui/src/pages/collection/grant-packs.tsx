import { PACK_KINDS, PACK_SPECS, type PackKind } from "@plaza/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import { CARDS_ME_KEY } from "../../lib/cards-api";
import { COLLECTION_ME_KEY, CollectionApiError, grantPacks } from "../../lib/collection-api";
import { packTitle } from "./pack-face";

/** Admin only, a real write: hand a person packs. Collapsed by default so it stays out of the way. */
export function GrantPacks() {
  const queries = useQueryClient();
  const [open, setOpen] = useState(false);
  const [sub, setSub] = useState("");
  const [kind, setKind] = useState<PackKind>("standard");
  const [count, setCount] = useState(1);
  const [message, setMessage] = useState<string | null>(null);

  const grant = useMutation({
    mutationFn: () => grantPacks({ sub: sub.trim(), kind, count }),
    onSuccess: (result) => {
      setMessage(`Granted ${result?.granted ?? count} ${PACK_SPECS[kind].label.toLowerCase()}(s).`);
      void queries.invalidateQueries({ queryKey: COLLECTION_ME_KEY });
      void queries.invalidateQueries({ queryKey: CARDS_ME_KEY });
    },
    onError: (error) =>
      setMessage(error instanceof CollectionApiError ? `Could not grant: ${error.code}` : "Could not grant packs."),
  });

  return (
    <div className="rounded-xl bg-layer-1 p-3" data-testid="grant-packs">
      <Button variant="ghost" size="sm" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <ChevronDown className={open ? "rotate-180" : ""} aria-hidden />
        Grant packs (admin)
      </Button>
      {open && (
        <form
          className="mt-3 flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            setMessage(null);
            if (sub.trim()) grant.mutate();
          }}
        >
          <div className="flex min-w-48 flex-1 flex-col gap-1.5">
            <Label htmlFor="grant-sub">Person (sub)</Label>
            <Input id="grant-sub" value={sub} onChange={(event) => setSub(event.target.value)} placeholder="user sub" />
          </div>
          <div className="flex w-56 flex-col gap-1.5">
            <Label htmlFor="grant-kind">Kind</Label>
            <Select value={kind} onValueChange={(value) => setKind(value as PackKind)}>
              <SelectTrigger id="grant-kind">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PACK_KINDS.map((value) => (
                  <SelectItem key={value} value={value}>
                    {packTitle(value)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <p className="basis-full text-13 text-secondary" data-testid="grant-hint">
            {PACK_SPECS[kind].size} cards. {PACK_SPECS[kind].hint}.
          </p>
          <div className="flex w-24 flex-col gap-1.5">
            <Label htmlFor="grant-count">Count</Label>
            <Input
              id="grant-count"
              type="number"
              min={1}
              max={20}
              value={count}
              onChange={(event) => setCount(Math.min(20, Math.max(1, Number(event.target.value) || 1)))}
            />
          </div>
          <Button type="submit" disabled={grant.isPending || !sub.trim()}>
            Grant
          </Button>
          {message && (
            <p role="status" className="basis-full text-13 text-secondary">
              {message}
            </p>
          )}
        </form>
      )}
    </div>
  );
}
