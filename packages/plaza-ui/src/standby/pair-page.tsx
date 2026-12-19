import type { DeviceKind, PairingError } from "@plaza/contracts";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { PageHeader } from "../components/ui/page-header";
import { useMe } from "../hooks/use-me";
import { approvePairing, fetchPairingRequest } from "./api";
import { usePlazaLocation } from "../plaza-context";

const ERRORS: Record<PairingError["error"], string> = {
  wrong_number: "Wrong number. The tablet shows a new code.",
  expired: "Code expired. Scan the new one.",
  not_found: "No tablet is waiting with this code.",
  admin_only: "Only admins can pair a room board.",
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
      <label className="flex flex-col gap-1 text-13 font-medium">
        Code on the tablet
        <input
          className="h-11 rounded-md border bg-surface-1 px-3 font-mono text-18 tracking-wide uppercase max-sm:text-16"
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
    <section className="mx-auto flex w-full max-w-md flex-col gap-4">
      <PageHeader back={{ to: href("/display"), label: "Display" }} title="Pair a screen" />

      {!code && <CodeForm />}

      {approve.isSuccess && approve.data === null ? (
        <Card>
          <h2 className="text-14 font-semibold">Paired</h2>
          <p className="mt-1 text-13 text-secondary">
            Edit its board from{" "}
            <Link className="text-accent-primary underline" to={href("/display")}>
              Display
            </Link>
            .
          </p>
        </Card>
      ) : error ? (
        <Card className="border-danger-strong/40 text-13" role="alert">
          {ERRORS[error]}
        </Card>
      ) : request.data?.ok ? (
        <Card className="flex flex-col gap-4">
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-13 font-medium">Board</legend>
            <label className="flex min-h-10 items-center gap-2 text-14">
              <input type="radio" checked={kind === "pribadi"} onChange={() => setKind("pribadi")} />
              My board
            </label>
            <label className={`flex min-h-10 items-center gap-2 text-14 ${isAdmin ? "" : "opacity-50"}`}>
              <input type="radio" disabled={!isAdmin} checked={kind === "ruang"} onChange={() => setKind("ruang")} />
              A new room board{isAdmin ? "" : " (admins only)"}
            </label>
          </fieldset>
          <p className="rounded-lg bg-layer-2 p-3 text-13" aria-live="polite">
            {kind === "pribadi"
              ? "Shows your tasks and calendar. Anyone near the screen can read them."
              : "Shared board with room-safe widgets only. Admins edit it."}
          </p>
          <label className="flex flex-col gap-1 text-13 font-medium">
            Name
            <input
              className="h-10 rounded-md border bg-surface-1 px-3 max-sm:text-16"
              value={name}
              maxLength={60}
              onChange={(e) => setName(e.target.value)}
              placeholder={kind === "pribadi" ? "Desk tablet" : "Gudang Kosambi"}
            />
          </label>
          <div className="flex flex-col gap-2">
            <p className="text-13 font-medium">Tap the number on the screen</p>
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
        </Card>
      ) : code && (request.isLoading || request.isError) ? (
        <p className="text-13 text-secondary">{request.isError ? "Plaza is not answering." : "Looking…"}</p>
      ) : null}
    </section>
  );
}
