import type { ProfileAuditAction } from "@plaza/contracts";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { Link } from "react-router";
import { usePlazaLocation } from "../../plaza-context";
import { ApiError } from "../common/http";
import { fetchProfileAudit, PROFILE_AUDIT_KEY, profileErrorText } from "./profiles-api";
import { Skeleton } from "../../components/ui/skeleton";
import { TableScroll } from "../../components/ui/table-scroll";

const WHEN = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" });
const ACTION: Record<ProfileAuditAction, string> = {
  publish: "made public",
  unpublish: "made colleagues only",
  takedown: "unpublished by an admin",
  release: "allowed to publish again",
  handle_change: "changed handle",
};

/** `/profile/audit` (admins): who published, unpublished, took down or renamed which page. */
export function ProfileAuditPage() {
  const { href } = usePlazaLocation();
  const query = useQuery({ queryKey: PROFILE_AUDIT_KEY, queryFn: fetchProfileAudit, retry: false });
  return (
    <section className="flex flex-col gap-4">
      <header className="flex flex-col gap-2">
        <Link
          to={href("/profile")}
          className="inline-flex items-center gap-1 self-start text-14 text-secondary hover:text-primary"
        >
          <ArrowLeft className="size-4" aria-hidden /> Profile
        </Link>
        <h1 className="text-24 font-semibold tracking-tight">Profile audit log</h1>
        <p className="text-secondary">The newest 200 changes to profile pages.</p>
      </header>
      {query.isPending && <Skeleton className="h-48 rounded-xl bg-layer-1" aria-label="Loading" />}
      {query.isError && (
        <p className="text-14 text-danger-primary">
          {query.error instanceof ApiError && query.error.status === 403
            ? "Only admins can read the audit log."
            : profileErrorText(null)}
        </p>
      )}
      {query.data && (
        <TableScroll label="Profile changes" className="rounded-xl bg-layer-1">
          <table className="w-full min-w-[22rem] text-left text-14">
            <thead className="text-12 text-secondary">
              <tr>
                <th scope="col" className="px-4 py-2 font-medium">
                  When
                </th>
                <th scope="col" className="px-4 py-2 font-medium">
                  Page
                </th>
                <th scope="col" className="px-4 py-2 font-medium">
                  What
                </th>
                <th scope="col" className="px-4 py-2 font-medium">
                  By
                </th>
                <th scope="col" className="px-4 py-2 font-medium">
                  Reason
                </th>
              </tr>
            </thead>
            <tbody>
              {query.data.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-secondary">
                    Nothing yet.
                  </td>
                </tr>
              )}
              {query.data.map((entry) => (
                <tr key={entry.id} className="align-top odd:bg-layer-transparent-hover">
                  <td className="px-4 py-2 whitespace-nowrap tabular-nums">{WHEN.format(new Date(entry.at))}</td>
                  <td className="px-4 py-2">
                    <Link to={href(`/profile/${encodeURIComponent(entry.target_sub)}`)} className="hover:underline">
                      {entry.target_name}
                    </Link>
                  </td>
                  <td className="px-4 py-2">
                    {ACTION[entry.action]}
                    {entry.action === "handle_change" && typeof entry.detail?.["to"] === "string"
                      ? ` to @${entry.detail["to"]}`
                      : ""}
                  </td>
                  <td className="px-4 py-2">{entry.actor_name}</td>
                  <td className="min-w-48 px-4 py-2 [overflow-wrap:anywhere]">{entry.reason ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      )}
    </section>
  );
}
