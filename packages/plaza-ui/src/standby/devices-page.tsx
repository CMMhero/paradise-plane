import type { StandbyBoard, StandbyDevice } from "@plaza/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Play } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { Button } from "../components/ui/button";
import { Section } from "../components/ui/card";
import { PageHeader } from "../components/ui/page-header";
import { autoStore, fetchDevices, fetchMyFeed, revokeDevice, saveDeviceBoardAsUser, saveMyBoard } from "./api";
import { BoardEditor } from "./board-editor";
import { useNow, useOrientation } from "./hooks";
import { NewTabCard } from "./new-tab-card";
import { ScreensaverSettingsCard } from "./screensaver-settings";
import { enterFullscreen } from "./standby-screen";
import { usePlazaLocation } from "../plaza-context";
import { useEmbedded } from "../features/lobby/apps/embedded";

function seen(device: StandbyDevice): string {
  if (!device.last_seen_at) return "Never connected";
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
  const embedded = useEmbedded();
  const devices = useQuery({ queryKey: ["standby-devices"], queryFn: fetchDevices });
  const mine = useQuery({ queryKey: ["standby-feed", "me-editor"], queryFn: fetchMyFeed });
  const [editing, setEditing] = useState<Editing>(null);
  const now = useNow(1000);
  const orientation = useOrientation();
  const revoke = useMutation({
    mutationFn: revokeDevice,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["standby-devices"] }),
  });

  const editor = (title: string, initial: StandbyBoard, kind: StandbyDevice["kind"], save: typeof saveMyBoard) => (
    <section className="flex flex-col gap-4">
      <PageHeader title={title} />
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
    return editor("Your Standby", mine.data.board, "pribadi", async (board) => {
      const result = await saveMyBoard(board);
      if (result.ok) autoStore.write(board.auto);
      return result;
    });
  }
  const device = editing?.kind === "device" ? devices.data?.find((d) => d.id === editing.id) : undefined;
  if (device) {
    return editor(device.name, device.board, device.kind, (board) => saveDeviceBoardAsUser(device.id, board));
  }

  return (
    <section className="flex flex-col gap-4">
      {!embedded && <PageHeader title="Display" />}

      <Section title="Your Standby">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            onClick={() => {
              // In the lobby panel Standby cannot go full screen; the panel offers a new tab instead.
              if (!embedded) enterFullscreen();
              void navigate(`${href("/standby")}?from=${encodeURIComponent(href("/display"))}&start=manual`);
            }}
          >
            <Play /> Start Standby
          </Button>
          <Button size="sm" variant="outline" disabled={!mine.data} onClick={() => setEditing({ kind: "mine" })}>
            <Pencil /> Edit my board
          </Button>
          <span className="text-12 text-secondary max-sm:hidden">Shift+S anywhere in Plaza</span>
        </div>
      </Section>

      <NewTabCard />
      <ScreensaverSettingsCard />

      <Section title="Pair a screen">
        <p className="text-13 text-secondary">
          Open{" "}
          <b className="font-semibold break-all text-primary">
            {location.host}
            {devicePage}?pair=1
          </b>{" "}
          on the screen and scan its code.
        </p>
        <Button asChild size="sm" variant="outline" className="self-start">
          <Link to={href("/standby/pair")}>Type the code instead</Link>
        </Button>
      </Section>

      {devices.isError && <p className="text-13 text-danger-primary">Could not load your screens.</p>}

      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {devices.data?.map((d) => (
          <li key={d.id} className="flex flex-col gap-3 rounded-xl bg-layer-1 p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-14 font-medium">{d.name}</p>
                <p className="text-12 text-secondary">
                  {d.kind === "ruang" ? "Room board" : "Personal"} · {seen(d)}
                </p>
              </div>
            </div>
            {d.can_edit ? (
              <div className="flex gap-2">
                <Button size="sm" onClick={() => setEditing({ kind: "device", id: d.id })}>
                  Edit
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
              <p className="text-12 text-secondary">Managed by admins</p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
