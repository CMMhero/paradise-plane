import type { DeviceKind, PairingError } from "@plaza/contracts";
import { useMutation, useQuery } from "@tanstack/react-query";
import { MonitorSmartphone } from "lucide-react";
import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { Button } from "../components/ui/button";
import { useMe } from "../hooks/use-me";
import { approvePairing, fetchPairingRequest } from "./api";
import { usePlazaLocation } from "../plaza-context";

const ERRORS: Record<PairingError["error"], string> = {
  wrong_number: "That isn't the number on the tablet. It now shows a new code; scan it again.",
  expired: "This code has expired. The tablet shows a new one; scan it again.",
  not_found: "No tablet is waiting with this code. Check the letters on the tablet.",
  admin_only: "Only a Plaza admin can pair a room board.",
};

function CodeForm() {
  const [, setParams] = useSearchParams();
  const [code, setCode] = useState("");
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        setParams({ code: code.replace(/[^a-z0-9]/gi, "").toUpperCase() });
      }}
    >
      <label className="flex flex-col gap-1 text-14 font-medium">
        Code on the tablet
        <input
          className="h-11 rounded-md border bg-surface-1 px-3 font-mono text-18 tracking-wide uppercase"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="ABCD-EFGH"
          autoCapitalize="characters"
          autoComplete="off"
        />
      </label>
      <Button type="submit" disabled={code.replace(/[^a-z0-9]/gi, "").length !== 8}>
        Continue
      </Button>
    </form>
  );
}

/** `/standby/pair?code=…`: the phone side of pairing. The QR on the tablet links here. */
export function PairPage() {
  const { href } = usePlazaLocation();
  const [params] = useSearchParams();
  const code = params.get("code") ?? "";
  const me = useMe();
  const isAdmin = me.data?.role === "admin";
  const [kind, setKind] = useState<DeviceKind>("pribadi");
  const [name, setName] = useState("");

  const request = useQuery({
    queryKey: ["standby-pairing", code],
    queryFn: () => fetchPairingRequest(code),
    enabled: code.length > 0,
    retry: false,
  });
  const approve = useMutation({
    mutationFn: (number: number) =>
      approvePairing(code, {
        number,
        kind,
        name: name.trim() || (kind === "pribadi" ? `${me.data?.name ?? "My"}'s tablet` : "Room board"),
      }),
  });

  const error = approve.data ?? (request.data && !request.data.ok ? request.data.error : null);

  return (
    <section className="mx-auto flex max-w-md flex-col gap-6">
      <header className="flex items-start gap-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent-primary/10 text-accent-primary">
          <MonitorSmartphone className="size-5" aria-hidden />
        </span>
        <div className="flex flex-col gap-1">
          <h1 className="text-24 font-semibold tracking-tight">Pair a tablet</h1>
          <p className="text-secondary">Turn a docked tablet into a Standby display.</p>
        </div>
      </header>

      {!code && <CodeForm />}

      {approve.isSuccess && approve.data === null ? (
        <div className="rounded-xl border bg-layer-1 p-5">
          <h2 className="font-semibold">Paired</h2>
          <p className="mt-1 text-14 text-secondary">
            The tablet shows its board now. Change what's on it from{" "}
            <Link className="text-accent-primary underline" to={href("/standby/devices")}>
              Standby
            </Link>{" "}
            or by pressing and holding the screen.
          </p>
        </div>
      ) : error ? (
        <div className="rounded-xl border border-danger-strong/40 bg-layer-1 p-5 text-14" role="alert">
          {ERRORS[error]}
        </div>
      ) : request.data?.ok ? (
        <div className="flex flex-col gap-5 rounded-xl border bg-layer-1 p-5">
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-14 font-medium">Which board should this screen show?</legend>
            <label className="flex items-center gap-2 text-14">
              <input type="radio" checked={kind === "pribadi"} onChange={() => setKind("pribadi")} />
              My board
            </label>
            <label className={`flex items-center gap-2 text-14 ${isAdmin ? "" : "opacity-50"}`}>
              <input type="radio" disabled={!isAdmin} checked={kind === "ruang"} onChange={() => setKind("ruang")} />
              A new room board{isAdmin ? "" : " (admins only)"}
            </label>
          </fieldset>
          <p className="rounded-lg bg-layer-2 p-3 text-14" aria-live="polite">
            {kind === "pribadi"
              ? `This screen will show your tasks, calendar, weather and timers as ${me.data?.name ?? "you"}, using the layout of your board. Anyone near it can read them.`
              : "This screen becomes a shared board. It shows only room-safe widgets (clock, calendar, weather, countdowns) and nothing personal. Plaza admins change its layout."}
          </p>
          <label className="flex flex-col gap-1 text-14 font-medium">
            Name
            <input
              className="h-10 rounded-md border bg-surface-1 px-3"
              value={name}
              maxLength={60}
              onChange={(e) => setName(e.target.value)}
              placeholder={kind === "pribadi" ? "Desk tablet" : "Gudang Kosambi"}
            />
          </label>
          <div className="flex flex-col gap-2">
            <p className="text-14 font-medium">Tap the number the screen shows</p>
            <div className="grid grid-cols-3 gap-3">
              {request.data.request.choices.map((number) => (
                <Button
                  key={number}
                  variant="outline"
                  className="h-16 text-24 font-bold tabular-nums"
                  disabled={approve.isPending}
                  onClick={() => approve.mutate(number)}
                >
                  {number}
                </Button>
              ))}
            </div>
          </div>
        </div>
      ) : code && (request.isLoading || request.isError) ? (
        <p className="text-14 text-secondary">{request.isError ? "Plaza is not answering." : "Looking…"}</p>
      ) : null}
    </section>
  );
}
