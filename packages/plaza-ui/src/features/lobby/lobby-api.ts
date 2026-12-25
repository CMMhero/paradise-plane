import {
  LobbyAvatar,
  LobbyMe,
  LobbyPeek,
  LobbySettings,
  ModerationList,
  ModerationRecord,
  type ModerationInput,
  readPeek,
} from "@plaza/contracts";
import { z } from "zod";
import { apiJson } from "../common/http";

let asking: Promise<LobbyMe> | null = null;
/** You in the lobby. The session, the unlock toast and the page all ask as the lobby opens: they share one answer. */
export const fetchLobbyMe = (): Promise<LobbyMe> => {
  if (asking) return asking;
  const mine = apiJson(LobbyMe, "/lobby/me").finally(() => {
    if (asking === mine) asking = null;
  });
  return (asking = mine);
};
/** A write is on its way: an answer from before it must not be handed to who asks after it. */
const askAnew = () => void (asking = null);
export const saveAvatar = (avatar: LobbyAvatar) =>
  apiJson(LobbyAvatar, "/lobby/avatar", { method: "PUT", body: avatar }).finally(askAnew);
export const fetchModeration = () => apiJson(ModerationList, "/lobby/moderation");
export const createModeration = (input: ModerationInput) =>
  apiJson(ModerationRecord, "/lobby/moderation", { method: "POST", body: input });
export const liftModeration = (id: number) => apiJson(z.undefined(), `/lobby/moderation/${id}`, { method: "DELETE" });
export const saveLobbySettings = (settings: LobbySettings) =>
  apiJson(LobbySettings, "/lobby/settings", { method: "PUT", body: settings }).finally(askAnew);
export const fetchLobbyPeek = () => apiJson(LobbyPeek, "/lobby/peek").then(readPeek);
