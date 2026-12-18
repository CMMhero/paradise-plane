import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye } from "lucide-react";
import { Button } from "../../../components/ui/button";
import { fetchHidden, unhideAccount } from "../api";

/** Admin only: accounts hidden from every board, such as test accounts. */
export function HiddenAccounts() {
  const queryClient = useQueryClient();
  const hidden = useQuery({ queryKey: ["leaderboard", "hidden"], queryFn: fetchHidden });
  const restore = useMutation({
    mutationFn: unhideAccount,
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["leaderboard"] }),
  });
  if (!hidden.data?.length) return null;
  return (
    <section className="rounded-xl border bg-layer-1 p-5" aria-labelledby="hidden-heading">
      <h2 id="hidden-heading" className="text-14 font-semibold">
        Hidden from the boards
      </h2>
      <p className="mt-1 text-14 text-secondary">
        These accounts show on no board and earn no crowns. Only admins see this list.
      </p>
      <ul className="mt-2 divide-y">
        {hidden.data.map((account) => (
          <li key={account.sub} className="flex items-center justify-between gap-3 py-2">
            <span className="truncate text-14">{account.name}</span>
            <Button
              size="sm"
              variant="outline"
              disabled={restore.isPending}
              onClick={() => restore.mutate(account.sub)}
            >
              <Eye aria-hidden /> Show again
            </Button>
          </li>
        ))}
      </ul>
      {restore.isError && <p className="mt-2 text-14 text-danger-primary">That did not save. Try again.</p>}
    </section>
  );
}
