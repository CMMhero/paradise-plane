import type { LobbyPet } from "@plaza/contracts";
import { FIRST_PETS, type PetArt } from "./figure-pets-draw";
import { MORE_ANIMALS } from "./figure-pets-animals";
import { MORE_THINGS } from "./figure-pets-things";

type Species = Exclude<LobbyPet, "none">;

/** The drawings that come with the lobby. The rest (`figure-pets-late.ts`) load once somebody has one. */
const HERE: Partial<Record<Species, PetArt>> = { ...FIRST_PETS, ...MORE_ANIMALS, ...MORE_THINGS };
let late: Partial<Record<Species, PetArt>> | null = null;
let loading: Promise<void> | null = null;
let again = 0;

/** Loads the drawings that are not here yet. After a failure the next call a little later tries again. */
export function loadPets(): Promise<void> {
  loading ??= import("./figure-pets-late").then(
    (m) => {
      late = m.LATE_PETS;
    },
    () => {
      again = Date.now() + 5_000;
      loading = null;
    },
  );
  return loading;
}

/** How `pet` is drawn, or null while its drawing is on its way: this call sends for it. */
export function petArt(pet: Species): PetArt | null {
  const art = HERE[pet] ?? late?.[pet];
  if (art) return art;
  if (!late && !loading && Date.now() >= again) void loadPets();
  return null;
}

/** A wait for `pet`'s drawing, or null when it is here: for pictures that are painted once and kept. */
export const petOnItsWay = (pet: LobbyPet): Promise<void> | null =>
  pet === "none" || HERE[pet] || late ? null : loadPets();
