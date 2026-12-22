import { ProfileShowcase } from "../../pages/collection/showcase-strip";
import { TAKEDOWN_REASON_MAX } from "@plaza/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ShieldAlert, ShieldCheck } from "lucide-react";
import { useId, useState } from "react";
import { Link, useParams } from "react-router";
import { Button } from "../../components/ui/button";
import { Label } from "../../components/ui/label";
import { Textarea } from "../../components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";
import { useMe } from "../../hooks/use-me";
import { safeHref } from "../../lib/safe-href";
import { usePlazaLocation } from "../../plaza-context";
import { ApiError } from "../common/http";
import { stylesOf, useOwnStyles, usePeopleStyles } from "../../components/cosmetics";
import { ProfileCard, PublicBadge } from "./profile-card";
import { fetchProfile, profileErrorText, profileKey, releaseProfile, takedownProfile } from "./profiles-api";
import { Skeleton } from "../../components/ui/skeleton";

function TakedownDialog({ sub, name, onClose }: { sub: string; name: string; onClose: () => void }) {
  const id = useId();
  const client = useQueryClient();
  const [reason, setReason] = useState("");
  const takedown = useMutation({
    mutationFn: () => takedownProfile(sub, reason.trim()),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["profiles"] });
      onClose();
    },
  });
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Unpublish {name}'s page</DialogTitle>
          <DialogDescription>
            The public page goes offline now and {name} can't publish it again until an admin allows it. They get a
            notification with your reason, and the action is kept in the audit log.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (reason.trim().length >= 5) takedown.mutate();
          }}
        >
          <Label htmlFor={`${id}-reason`} className="block text-14">
            Reason
          </Label>
          <Textarea
            id={`${id}-reason`}
            value={reason}
            maxLength={TAKEDOWN_REASON_MAX}
            rows={3}
            required
            onChange={(event) => setReason(event.target.value)}
          />
          {takedown.isError && (
            <p className="text-14 text-danger-primary" role="alert">
              {profileErrorText(takedown.error instanceof ApiError ? takedown.error.code : null)}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="destructive" disabled={reason.trim().length < 5 || takedown.isPending}>
              Unpublish
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** A colleague's profile page inside Space (`/profile/<handle or sub>`). Admins can unpublish it from here. */
export function PersonProfilePage() {
  const { key = "" } = useParams();
  const { href } = usePlazaLocation();
  const me = useMe();
  const client = useQueryClient();
  const query = useQuery({ queryKey: profileKey(key), queryFn: () => fetchProfile(key), retry: false });
  const [takingDown, setTakingDown] = useState(false);
  const release = useMutation({
    mutationFn: (sub: string) => releaseProfile(sub),
    onSettled: () => client.invalidateQueries({ queryKey: ["profiles"] }),
  });

  const sub = query.data?.sub;
  const people = usePeopleStyles(sub ? [sub] : []);
  const ownStyles = useOwnStyles(query.data?.is_self ? sub : undefined);
  const styles = query.data?.is_self ? ownStyles : stylesOf(people, sub);

  if (query.isPending) return <Skeleton className="h-64 rounded-xl bg-layer-1" aria-label="Loading" />;
  if (query.isError)
    return (
      <section className="rounded-xl bg-layer-1 p-6">
        <h1 className="text-20 font-semibold">Profile not available</h1>
        <p className="mt-1 text-secondary">
          {profileErrorText(query.error instanceof ApiError ? query.error.code : null)}
        </p>
      </section>
    );

  const view = query.data;
  const isAdmin = me.data?.role === "admin";
  const actions = (
    <>
      {view.is_self && (
        <Button asChild variant="outline">
          <Link to={href("/profile/edit")}>Edit page</Link>
        </Button>
      )}
      {isAdmin && !view.is_self && !view.hold && (
        <Button variant="destructive" onClick={() => setTakingDown(true)}>
          <ShieldAlert aria-hidden /> Unpublish
        </Button>
      )}
      {isAdmin && view.hold && (
        <Button variant="outline" disabled={release.isPending} onClick={() => release.mutate(view.sub)}>
          <ShieldCheck aria-hidden /> Allow publishing
        </Button>
      )}
    </>
  );

  return (
    <section className="flex flex-col gap-4">
      <ProfileCard
        view={view}
        styles={styles}
        status={
          <>
            <PublicBadge isPublic={view.is_public} />
            {view.public_url && (
              <a
                href={safeHref(view.public_url)}
                target="_blank"
                rel="noopener"
                className="text-accent-primary hover:underline"
              >
                Open public page
              </a>
            )}
          </>
        }
        actions={actions}
        after={!view.hold && <ProfileShowcase sub={view.sub} name={view.name} />}
      />
      {view.hold && (
        <p className="rounded-xl bg-danger-primary/10 p-4 text-14" role="status">
          Unpublished by an admin: {view.hold.reason}
        </p>
      )}
      {takingDown && <TakedownDialog sub={view.sub} name={view.name} onClose={() => setTakingDown(false)} />}
    </section>
  );
}
