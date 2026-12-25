import { DEFAULT_AVATAR, type LobbyAvatar } from "@plaza/contracts";
import { createContext, useContext, type ReactNode } from "react";
import { useLobbyMe } from "../../features/lobby/use-lobby";

/**
 * Whom the previews are about. Looks are drawn on this person's figure and styles on their picture, so somebody's
 * showcase shows them and not the one who looks. Without a provider it is the viewer.
 */
export type Persona = { avatar: LobbyAvatar | null; picture: string | null };

const Context = createContext<Persona | null>(null);
export const PersonaProvider = ({ value, children }: { value: Persona; children: ReactNode }) => (
  <Context.Provider value={value}>{children}</Context.Provider>
);
export const usePersona = (): Persona | null => useContext(Context);

/** The figure a look part is tried on: the person's, else your own. */
export function useFigure(): LobbyAvatar {
  const persona = usePersona();
  const own = useLobbyMe().data;
  return persona?.avatar ?? (persona ? DEFAULT_AVATAR : (own?.avatar ?? DEFAULT_AVATAR));
}
