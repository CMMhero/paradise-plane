import type { EquippedStyles } from "@plaza/contracts";
import { Avatar, AvatarFallback, AvatarImage } from "../../components/ui/avatar";
import { AvatarBorder, ProfileFrame, StyledName } from "../../components/cosmetics";
import { usePersona } from "./persona";
import { initialsOf } from "./style-labels";
import type { StyleKind } from "./collection-model";

/**
 * A small version of the person with `wearing` applied: avatar ring, written name, card frame and the
 * background behind it. `override` swaps in the item being previewed.
 */
export function StylePreview({
  name,
  wearing,
  override,
}: {
  name: string;
  wearing: EquippedStyles;
  override?: { kind: StyleKind; id: string };
}) {
  const picture = usePersona()?.picture;
  const shown: EquippedStyles = override ? { ...wearing, [override.kind]: override.id } : wearing;
  return (
    <ProfileFrame cardStyle={shown.card_style} background={shown.background} className="p-4">
      <div className="flex items-center gap-3 rounded-xl bg-surface-1 px-4 py-3" data-testid="style-preview">
        <AvatarBorder border={shown.border} size={56}>
          <Avatar className="size-14">
            {picture && <AvatarImage src={picture} alt="" />}
            <AvatarFallback className="text-16 font-semibold">{initialsOf(name)}</AvatarFallback>
          </Avatar>
        </AvatarBorder>
        <div className="flex min-w-0 flex-col">
          <StyledName nameStyle={shown.name_style} as="strong" className="truncate text-16">
            {name}
          </StyledName>
          <span className="text-13 text-secondary">Paradise Plaza</span>
        </div>
      </div>
    </ProfileFrame>
  );
}
