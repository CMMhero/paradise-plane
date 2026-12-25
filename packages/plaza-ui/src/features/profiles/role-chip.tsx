import { personaMark, type CardModel, type CardRole } from "@plaza/contracts";
import { Medal } from "../../components/achievements/medal";
import { Popover, PopoverContent, PopoverTrigger } from "../../components/ui/popover";
import { Hint } from "../../components/ui/tooltip";
import { usePlazaLocation } from "../../plaza-context";
import { PlazaLink } from "./plaza-link";

const CHIP =
  "inline-flex min-h-7 max-w-full items-center gap-1.5 rounded-full bg-layer-2 py-0.5 pr-2.5 pl-1 text-left text-12 font-semibold outline-none transition-colors hover:bg-layer-3 focus-visible:ring-2 focus-visible:ring-accent-strong pointer-coarse:min-h-11 pointer-coarse:pr-3.5 pointer-coarse:pl-2";

function RoleMedal({ role, size }: { role: Pick<CardRole, "persona">; size: number }) {
  return <Medal mark={personaMark(role.persona)} tier="gold" size={size} />;
}

/** The Wrapped role: its medal and "Sprinter · 2026". Hover for the line about it; tap for that, why, and older years. */
function RoleChip({ role }: { role: CardRole }) {
  return (
    <Popover>
      <Hint label={role.about}>
        <PopoverTrigger className={CHIP} aria-label={`Wrapped role: ${role.label}`} data-testid="profile-role">
          <RoleMedal role={role} size={24} />
          <span className="min-w-0 truncate">{role.label}</span>
        </PopoverTrigger>
      </Hint>
      <PopoverContent align="start" className="w-72" data-testid="profile-role-detail">
        <div className="flex items-start gap-3">
          <RoleMedal role={role} size={52} />
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className="text-14 font-semibold">{role.label}</p>
            <p className="text-13">{role.about}</p>
            <p className="text-12 text-secondary">{role.why}</p>
          </div>
        </div>
        {role.earlier.length > 0 && (
          <ul className="mt-3 flex flex-col gap-1.5 border-t border-subtle pt-2.5" aria-label="Earlier years">
            {role.earlier.map((past) => (
              <li key={past.year} className="flex items-center gap-2 text-12 text-secondary">
                <RoleMedal role={past} size={22} /> {past.label}
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}

/**
 * The role beside the name. An owner who has not watched their open Wrapped gets the way there and nothing else, not
 * even an older role in its place: that one is in the Wrapped's list once they have.
 */
export function ProfileRoleTag({
  card,
  onNavigate,
}: {
  card: Pick<CardModel, "role" | "rolePending">;
  onNavigate?: () => void;
}) {
  const { href } = usePlazaLocation();
  if (card.rolePending !== null)
    return (
      <PlazaLink to={href("/wrapped")} onClick={onNavigate} className={CHIP} data-testid="profile-role-pending">
        <Medal mark={{ group: "crown", emblem: "sparkles" }} tier="gold" size={24} />
        <span className="min-w-0">Open your Wrapped to see your role</span>
      </PlazaLink>
    );
  return card.role ? <RoleChip role={card.role} /> : null;
}
