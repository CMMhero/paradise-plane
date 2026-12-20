import {
  LobbyAvatar,
  LobbyMe,
  LobbyPeek,
  LobbySettings,
  ModerationList,
  ModerationRecord,
  type ModerationInput,
} from "@plaza/contracts";
import { z } from "zod";
import { apiJson } from "../common/http";

export const fetchLobbyMe = () => apiJson(LobbyMe, "/lobby/me");
export const saveAvatar = (avatar: LobbyAvatar) =>
  apiJson(LobbyAvatar, "/lobby/avatar", { method: "PUT", body: avatar });
export const fetchModeration = () => apiJson(ModerationList, "/lobby/moderation");
export const createModeration = (input: ModerationInput) =>
  apiJson(ModerationRecord, "/lobby/moderation", { method: "POST", body: input });
export const liftModeration = (id: number) => apiJson(z.undefined(), `/lobby/moderation/${id}`, { method: "DELETE" });
export const saveLobbySettings = (settings: LobbySettings) =>
  apiJson(LobbySettings, "/lobby/settings", { method: "PUT", body: settings });
export const fetchLobbyPeek = () => apiJson(LobbyPeek, "/lobby/peek");
