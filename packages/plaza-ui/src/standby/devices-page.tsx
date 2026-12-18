import type { StandbyBoard, StandbyDevice } from "@plaza/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MonitorSmartphone, Pencil, Play } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { Button } from "../components/ui/button";
import { autoStore, fetchDevices, fetchMyFeed, revokeDevice, saveDeviceBoardAsUser, saveMyBoard } from "./api";
import { BoardEditor } from "./board-editor";
import { useNow, useOrientation } from "./hooks";
import { enterFullscreen } from "./standby-screen";
import { usePlazaLocation } from "../plaza-context";

function seen(device: StandbyDevice): string {
  if (!device.last_seen_at) return "Not connected yet";
  const minutes = Math.round((Date.now() - Date.parse(device.last_seen_at)) / 60_000);
  if (minutes < 2) return "Online";
  if (minutes < 120) return `Last seen ${minutes} min ago`;
  return `Last seen ${new Date(device.last_seen_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}`;
}

type Editing = { kind: "mine" } | { kind: "device"; id: string } | null;

/** `/standby/devices`: your own Standby, your paired screens and the room boards. */
export function StandbyDevicesPage() {
  const { href, devicePage } = usePlazaLocation();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const devices = useQuery({ queryKey: ["standby-devices"], queryFn: fetchDevices });
  const mine = useQuery({ queryKey: ["standby-feed", "me-editor"], queryFn: fetchMyFeed });
  const [editing, setEditing] = useState<Editing>(null);
  const now = useNow(1000);
  const orientation = useOrientation();
  const revoke = useMutation({
    mutationFn: revokeDevice,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["standby-devices"] }),
  });

  const editor = (
    title: string,
    note: string,
    initial: StandbyBoard,
    kind: StandbyDevice["kind"],
    save: typeof saveMyBoard,
  ) => (
    <section className="flex flex-col gap-4">
      <h1 className="text-24 font-semibold tracking-tight">{title}</h1>
      <p className="text-14 text-secondary">{note}</p>
      <BoardEditor
        initial={initial}
        kind={kind}
        now={now}
        orientation={orientation}
        onSave={async (board) => {
          const result = await save(board);
          if (result.ok) {
            for (const key of ["standby-devices", "standby-feed", "standby-auto"]) {
              await queryClient.invalidateQueries({ queryKey: [key] });
            }
          }
          return result;
        }}
        onDone={() => setEditing(null)}
      />
    </section>
  );

  if (editing?.kind === "mine" && mine.data) {
    return editor(
      "Your Standby",
      "Shown on any screen where you are signed in. Starting by itself applies to this browser too.",
      mine.data.board,
      "pribadi",
      async (board) => {
        const result = await saveMyBoard(board);
        if (result.ok) autoStore.write(board.auto);
        return result;
      },
    );
  }
  const device = editing?.kind === "device" ? devices.data?.find((d) => d.id === editing.id) : undefined;
  if (device) {
    return editor(
      device.name,
      device.kind === "ruang"
        ? "Saving pushes this board to the screen within a minute."
        : "The screen picks up the change within a minute.",
      device.board,
      device.kind,
      (board) => saveDeviceBoardAsUser(device.id, board),
    );
  }

  return (
    <section className="flex flex-col gap-6">
      <header className="flex items-start gap-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent-primary/10 text-accent-primary">
          <MonitorSmartphone className="size-5" aria-hidden />
        </span>
        <div className="flex flex-col gap-1">
          <h1 className="text-24 font-semibold tracking-tight">Standby</h1>
          <p className="text-secondary">
            A full-screen display of the clock, your tasks, calendar, weather and timers, on any screen.
          </p>
        </div>
      </header>

      <div className="flex flex-col gap-3 rounded-xl border bg-layer-1 p-5 text-14">
        <h2 className="font-semibold">Your own Standby</h2>
        <p className="text-secondary">
          On this PC, laptop or phone you're already signed in, so nothing to pair. Press{" "}
          <kbd className="rounded border bg-layer-2 px-1.5 py-0.5 text-12">Shift</kbd>+
          <kbd className="rounded border bg-layer-2 px-1.5 py-0.5 text-12">S</kbd> on any Plaza page, or use the Standby
          button at the top. Any key or click brings you back.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            onClick={() => {
              enterFullscreen();
              void navigate(`${href("/standby")}?from=${encodeURIComponent(href("/standby/devices"))}&start=manual`);
            }}
          >
            <Play /> Start Standby
          </Button>
          <Button size="sm" variant="outline" disabled={!mine.data} onClick={() => setEditing({ kind: "mine" })}>
            <Pencil /> Edit my board
          </Button>
        </div>
      </div>

      <div className="rounded-xl border bg-layer-1 p-5 text-14">
        <h2 className="font-semibold">Pair a shared or docked screen</h2>
        <p className="mt-1 text-secondary">
          For a tablet on a dock, a room board or a TV that nobody signs in to: open{" "}
          <b className="text-primary">
            {location.host}
            {devicePage}?pair=1
          </b>{" "}
          on it and scan the code with your phone, or{" "}
          <Link className="text-accent-primary underline" to={href("/standby/pair")}>
            type the code
          </Link>
          .
        </p>
      </div>

      {devices.isError && <p className="text-14 text-danger-primary">Couldn't load your screens.</p>}

      <ul className="grid gap-3 sm:grid-cols-2">
        {devices.data?.map((d) => (
          <li key={d.id} className="flex flex-col gap-3 rounded-xl border bg-layer-1 p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-medium">{d.name}</p>
                <p className="text-12 text-secondary">
                  {d.kind === "ruang" ? "Room board" : `Personal · ${d.owner?.name ?? ""}`} · {seen(d)}
                </p>
              </div>
            </div>
            {d.can_edit ? (
              <div className="flex gap-2">
                <Button size="sm" onClick={() => setEditing({ kind: "device", id: d.id })}>
                  Edit board
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={revoke.isPending}
                  onClick={() => {
                    if (confirm(`Unpair ${d.name}? It goes back to the pairing code.`)) revoke.mutate(d.id);
                  }}
                >
                  Unpair
                </Button>
              </div>
            ) : (
              <p className="text-12 text-secondary">Room boards are managed by Plaza admins.</p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
