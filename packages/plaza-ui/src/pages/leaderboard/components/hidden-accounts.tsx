import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye } from "lucide-react";
import { Button } from "../../../components/ui/button";
import { Section } from "../../../components/ui/card";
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
    <Section title="Hidden from the boards" className="gap-1">
      <ul className="divide-y">
        {hidden.data.map((account) => (
          <li key={account.sub} className="flex items-center justify-between gap-3 py-2">
            <span className="truncate text-13">{account.name}</span>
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
      {restore.isError && <p className="text-13 text-danger-primary">That did not save. Try again.</p>}
    </Section>
  );
}
