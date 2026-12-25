import { DEFAULT_AVATAR, LobbyPet, MASCOT_IDS } from "@plaza/contracts";
import { useEffect, useState, type CSSProperties } from "react";
import { Button } from "../../components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../../components/ui/dialog";
import { cn } from "../../lib/utils";
import { partLabel } from "./avatar-parts";
import { MascotPortrait } from "./mascot-portrait";
import { PetPreview } from "./pet-preview";
import { useQuests, useWelcomed } from "./quests-api";
import { useLobbyMe } from "./use-lobby";
import { lobbySession } from "./use-lobby-session";
import "./quest-pet.css";

/** "Pipo", where a list of parts says "Pipo pet". */
export const petName = (pet: LobbyPet): string => partLabel("pet", pet).replace(/ pet$/, "");

/** The pet of a quest, small; in the shade until it is yours. */
export const PetPicture = ({ pet, dim }: { pet: LobbyPet; dim: boolean }) => {
  const mascot = MASCOT_IDS.find((id) => id === pet);
  return mascot ? (
    <span aria-hidden className={cn("shrink-0", dim && "opacity-60 grayscale")}>
      <MascotPortrait id={mascot} face={dim ? "calm" : "happy"} size={56} />
    </span>
  ) : null;
};

/** How often the lobby looks whether a quest is done. */
const LOOK_MS = 60_000;

/**
 * When a quest is finished its pet jumps out of a box, once ever (the server keeps that it was shown). `quiet`
 * holds it back while something else has the screen: cinematic mode, a round of golf.
 */
export function PetWelcome({ quiet }: { quiet: boolean }) {
  const { data } = useQuests(LOOK_MS);
  const welcomed = useWelcomed();
  const [pet, setPet] = useState<LobbyPet | null>(null);
  /** Shown on this page: an answer already on its way when the server was told must not bring one back. */
  const [shown, setShown] = useState<readonly string[]>([]);
  const next = data?.welcome.find((one) => !shown.includes(one));
  if (!pet && next && !quiet) {
    setShown([...shown, next]);
    setPet(LobbyPet.safeParse(next).data ?? null);
  }
  useEffect(() => {
    if (pet) welcomed(pet);
  }, [pet, welcomed]);
  return (
    <Dialog open={pet !== null} onOpenChange={(open) => !open && setPet(null)}>
      {pet && (
        <DialogContent className="sm:max-w-sm" data-testid="pet-welcome">
          <Welcome key={pet} pet={pet} onDone={() => setPet(null)} />
        </DialogContent>
      )}
    </Dialog>
  );
}

const BITS = Array.from({ length: 18 }, (_, i) => {
  const a = (i / 18) * Math.PI * 2;
  const far = 90 + (i % 3) * 26;
  return {
    "--x": `${Math.round(Math.cos(a) * far)}px`,
    "--y": `${Math.round(Math.sin(a) * far * 0.8 - 34)}px`,
    "--r": `${(i * 97) % 360}deg`,
    background: ["#ed1c24", "#f2e34a", "#1f63d6", "#22c55e"][i % 4],
  } as CSSProperties;
});

function Welcome({ pet, onDone }: { pet: LobbyPet; onDone: () => void }) {
  const me = useLobbyMe();
  const [state, setState] = useState<"idle" | "saving" | "failed">("idle");
  const name = petName(pet);
  const look = { ...DEFAULT_AVATAR, pet };
  const walk = async () => {
    const avatar = me.data?.avatar;
    if (!avatar) return setState("failed");
    setState("saving");
    try {
      // Theirs from the look they have on, with nothing of the old pet's but its name.
      await lobbySession().saveAvatar({ ...avatar, pet, pet_coat: DEFAULT_AVATAR.pet_coat });
      onDone();
    } catch {
      setState("failed");
    }
  };
  return (
    <>
      <DialogHeader>
        <DialogTitle className="pr-10">{name} wants to come with you</DialogTitle>
        <DialogDescription>
          You finished the quest, so {name} is yours to keep. You can only earn this pet, never buy it.
        </DialogDescription>
      </DialogHeader>
      <div className="relative grid h-52 place-items-center overflow-hidden rounded-xl bg-layer-2" aria-hidden>
        <span className="pz-quest-box absolute bottom-5 h-16 w-28">
          <span className="absolute inset-0 rounded-md bg-[#c9965b] shadow-[inset_0_-14px_0_#b58249]" />
          <span className="pz-quest-lid absolute -inset-x-1.5 -top-2.5 h-4 rounded bg-[#dcae74]" />
          <span className="absolute inset-y-0 left-1/2 w-4 -translate-x-1/2 bg-[#ed1c24]" />
        </span>
        {BITS.map((style, i) => (
          <span key={i} className="pz-quest-bit absolute size-2 rounded-[2px]" style={style} />
        ))}
        <div className="pz-quest-out relative w-full [&_canvas]:bg-transparent">
          <PetPreview avatar={look} mode="walk" height={170} />
        </div>
      </div>
      {state === "failed" && (
        <p role="alert" className="text-13 text-danger-primary">
          That did not save. You can put {name} on in Look, under Pet.
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={onDone}>
          Later
        </Button>
        <Button disabled={state === "saving"} onClick={() => void walk()}>
          Take {name} along
        </Button>
      </div>
    </>
  );
}
