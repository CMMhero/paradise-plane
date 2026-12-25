import { FIRST_WRAPPED_YEAR } from "@plaza/contracts";
import { Gift } from "lucide-react";
import { useCallback, useEffect } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Skeleton } from "../../components/ui/skeleton";
import { useEmbedded } from "../../features/lobby/apps/embedded";
import { useMe } from "../../hooks/use-me";
import { usePlazaLocation } from "../../plaza-context";
import { useMarkWatched, useSaveWrapped, useWrapped } from "./wrapped-api";
import { WrappedStory } from "./wrapped-story";

const opensLabel = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  });

/**
 * `/wrapped` (this year's, or the one you saved) and `/wrapped/:year` (a saved one, to replay any
 * time). Admins add `?as=<sub>` to preview someone else's, read only.
 */
export function WrappedPage() {
  const { href, home } = usePlazaLocation();
  const navigate = useNavigate();
  const params = useParams();
  const [search] = useSearchParams();
  const yearParam = Number(params.year ?? search.get("year") ?? NaN);
  const year = Number.isInteger(yearParam) && yearParam >= FIRST_WRAPPED_YEAR ? yearParam : undefined;
  const as = search.get("as") ?? undefined;
  const me = useMe();
  const wrapped = useWrapped(year, as);
  const save = useSaveWrapped();
  const watched = useMarkWatched();

  const embedded = useEmbedded();

  const close = useCallback(() => {
    // In the lobby's panel there is no home page to go to: the Collection it opened from.
    if (embedded) return void navigate(href("/collection"), { replace: true });
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) void navigate(-1);
    else void navigate(home, { replace: true });
  }, [navigate, home, embedded, href]);

  const data = wrapped.data;
  const own = !as || as === me.data?.sub;
  const markWatched = watched.mutate;
  const onFinished = useCallback(() => {
    if (data && own && (data.source === "live" || data.source === "saved")) markWatched(data.year);
  }, [data, own, markWatched]);

  // Esc still closes while loading or on the closed card.
  useEffect(() => {
    if (data?.stats) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [data?.stats, close]);

  if (wrapped.isPending)
    return <Skeleton className="h-[70vh] rounded-xl bg-layer-1" aria-label="Loading your Wrapped" />;
  if (wrapped.isError || !data)
    return (
      <Card>
        <p className="text-13 text-danger-primary">Couldn't load Wrapped.</p>
        <Button className="mt-3" variant="outline" size="sm" onClick={() => void wrapped.refetch()}>
          Try again
        </Button>
      </Card>
    );

  if (!data.stats)
    return (
      <Card className="flex flex-col items-start gap-3">
        <span className="grid size-10 place-items-center rounded-lg bg-accent-primary/10 text-accent-primary">
          <Gift className="size-5" aria-hidden />
        </span>
        <h1 className="text-20 font-semibold">Wrapped opens on {opensLabel(data.window.opens_at)}</h1>
        <p className="text-14 text-secondary">
          Every year from 18 December to 14 January you get your year at Paradise in a dozen slides. Saved ones stay in
          your Collection and on your profile, to replay any time.
        </p>
        <Button asChild variant="outline">
          <Link to={href("/collection")}>Go to the Collection</Link>
        </Button>
      </Card>
    );

  const preview =
    data.source === "preview"
      ? own
        ? "Admin preview"
        : `Preview: ${data.stats.person.name}`
      : data.source === "saved"
        ? `Saved ${new Date(data.saved_at!).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`
        : null;

  return (
    <WrappedStory
      key={`${data.year}:${data.source}`}
      stats={data.stats}
      previewLabel={preview}
      canSave={data.can_save}
      saving={save.isPending}
      onSave={() => save.mutate(data.year)}
      saveError={
        save.isError
          ? save.error.message === "space_unavailable"
            ? "Space didn't answer, so your work stats can't be saved yet. Try again in a moment."
            : "Couldn't save your Wrapped. Try again."
          : null
      }
      onFinished={onFinished}
      onClose={close}
    />
  );
}
