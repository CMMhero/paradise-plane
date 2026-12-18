import { DEFAULT_STATION, type RadioSnapshot } from "@plaza/contracts";
import { Radio } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { useMe } from "../../hooks/use-me";
import { fieldClass } from "../common/work-item-select";
import { AddBox } from "./add-box";
import { AdminPanel } from "./admin-panel";
import { ListenersList } from "./listeners-list";
import { NowPlayingCard } from "./now-playing";
import { QueueList } from "./queue-list";
import { OFF_COPY } from "./radio-format";
import { radioPlayer } from "./radio-player";
import { useRadioSnapshot, useStations } from "./use-radio";

function OffNotice({ off }: { off: NonNullable<RadioSnapshot["off"]> }) {
  return (
    <p className="rounded-xl border bg-layer-1 p-5 text-14" role="status">
      {OFF_COPY[off]}.
    </p>
  );
}

function StationPicker({
  stations,
  value,
  onChange,
}: {
  stations: { id: string; name: string }[];
  value: string;
  onChange: (id: string) => void;
}) {
  const id = useId();
  return (
    <div className="flex items-center gap-2 text-14">
      <label htmlFor={id} className="text-secondary">
        Station
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`${fieldClass} w-auto`}
      >
        {stations.map((station) => (
          <option key={station.id} value={station.id}>
            {station.name}
          </option>
        ))}
      </select>
    </div>
  );
}

export function RadioPage() {
  const me = useMe();
  const stations = useStations();
  const [stationId, setStationId] = useState(DEFAULT_STATION);
  const snapshot = useRadioSnapshot(stationId);
  const sub = me.data?.sub;

  useEffect(() => {
    if (sub) radioPlayer.use(sub);
  }, [sub]);

  // Keep a listen grant ready so Play starts the audio inside the click (Safari needs that).
  const off = snapshot.data?.off ?? null;
  useEffect(() => {
    if (off !== null) return;
    radioPlayer.prime(stationId);
    const timer = setInterval(() => radioPlayer.prime(stationId), 40_000);
    return () => clearInterval(timer);
  }, [stationId, off]);

  const person = me.data ? { sub: me.data.sub, isAdmin: me.data.role === "admin" } : null;
  const data = snapshot.data;
  const options = stations.data ?? [];

  return (
    <section className="flex flex-col gap-6">
      <header className="flex items-start gap-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent-primary/10 text-accent-primary">
          <Radio className="size-5" aria-hidden />
        </span>
        <div className="flex flex-1 flex-col gap-1">
          <h1 className="text-24 font-semibold tracking-tight">Radio</h1>
          <p className="text-secondary">
            One live stream for the office. Everyone hears the same song at the same time.
          </p>
        </div>
        {options.length > 1 && <StationPicker stations={options} value={stationId} onChange={setStationId} />}
      </header>
      {!data || !person ? (
        snapshot.isError || me.isError ? (
          <p className="text-14 text-danger-primary" role="status">
            The radio did not load.
          </p>
        ) : (
          <p className="text-14 text-secondary" role="status">
            Loading…
          </p>
        )
      ) : (
        <>
          {data.off && <OffNotice off={data.off} />}
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="flex flex-col gap-6">
              <NowPlayingCard snapshot={data} receivedAt={snapshot.dataUpdatedAt} me={person} />
              {data.off === null && <AddBox snapshot={data} me={person} />}
              <QueueList snapshot={data} me={person} />
            </div>
            <div className="flex flex-col gap-6">
              <ListenersList listeners={data.listeners} you={person.sub} />
            </div>
          </div>
          {person.isAdmin && <AdminPanel snapshot={data} />}
        </>
      )}
    </section>
  );
}
