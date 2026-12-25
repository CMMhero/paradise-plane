import type { PetArt } from "./figure-pets-draw";
import { FARM_PETS } from "./figure-pets-farm";
import { HOME_PETS } from "./figure-pets-home";
import { LEGENDS } from "./figure-pets-legends";
import { WONDERS } from "./figure-pets-wonders";
import { ZOO_PETS } from "./figure-pets-zoo";

/** The companions whose drawings load when one is first seen (`petArt` in `figure-pets-all.ts`). */
export const LATE_PETS = { ...HOME_PETS, ...FARM_PETS, ...ZOO_PETS, ...LEGENDS, ...WONDERS } satisfies Record<
  string,
  PetArt
>;
