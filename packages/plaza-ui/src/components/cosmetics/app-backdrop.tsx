import { COSMETIC_DEFAULTS } from "@plaza/contracts";
import { cn } from "../../lib/utils";
import { useCosmeticsArt } from "./cosmetics-art";
import "./cosmetics.css";
import "./cosmetics-backgrounds.css";

/** The background to show behind the app for someone who wears `worn`: only when they asked for it and wear one. */
export const appBackground = (worn: { background: string; app_background?: boolean | undefined }): string | null =>
  worn.app_background === true && worn.background !== COSMETIC_DEFAULTS.background ? worn.background : null;

/**
 * A worn background filling the box around it, softened, for the host to lay behind its panels. It takes no input
 * and says nothing to assistive technology. The box must be positioned and must not scroll.
 */
export function AppBackdrop({ background }: { background: string }) {
  useCosmeticsArt(true);
  return (
    <div aria-hidden className="pz-app-bg" data-app-background={background}>
      <div className={cn("pz-bg", `pz-bg--${background}`)} />
      <div className="pz-app-wash" />
    </div>
  );
}
