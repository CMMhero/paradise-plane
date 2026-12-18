import {
  GameCard,
  GameError,
  GamesResponse,
  KataPipaAnswers,
  type GameErrorCode,
  type GameId,
  type KataPipaMove,
  type PuzzleDate,
  type SambungPipaMove,
} from "@plaza/contracts";
import type { z } from "zod";
import { UnauthenticatedError } from "./api";
import { apiFetch } from "./api-client";

/** A move the server refused, with the reason the page shows. */
export class GameMoveError extends Error {
  override name = "GameMoveError";
  readonly code: GameErrorCode;

  constructor(code: GameErrorCode) {
    super(code);
    this.code = code;
  }
}

const REFUSAL_TEXT: Partial<Record<GameErrorCode, string>> = {
  not_a_word: "Not in the word list",
  day_changed: "A new puzzle is out. Loading it now.",
  finished: "You already finished today's puzzle",
  not_connected: "The water doesn't reach the valve yet",
};

/** What to tell the player when a move failed: the server's reason when it gave one, else `fallback`. */
export function refusalText(failure: unknown, fallback: string): string {
  return (failure instanceof GameMoveError && REFUSAL_TEXT[failure.code]) || fallback;
}

async function requestJson<T>(
  schema: z.ZodType<T>,
  path: string,
  init: { method?: "POST" | "PUT"; body?: string } = {},
): Promise<T> {
  const response = await apiFetch(path, {
    ...init,
    headers: { Accept: "application/json", "Content-Type": "application/json" },
  });
  if (response.status === 401) throw new UnauthenticatedError(false);
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const refused = GameError.safeParse(body);
    if (refused.success) throw new GameMoveError(refused.data.error);
    throw new Error(`${init.method ?? "GET"} ${path} returned ${response.status}`);
  }
  return schema.parse(body);
}

export const fetchGames = () => requestJson(GamesResponse, "/games");

export type MoveFor = { "kata-pipa": KataPipaMove; "sambung-pipa": SambungPipaMove };

export const sendMove = <G extends GameId>(game: G, date: PuzzleDate, move: MoveFor[G]) =>
  requestJson(GameCard, `/games/${game}/moves`, { method: "POST", body: JSON.stringify({ date, move }) });

export const fetchAnswers = () => requestJson(KataPipaAnswers, "/games/kata-pipa/answers");

export const saveAnswers = (words: string[]) =>
  requestJson(KataPipaAnswers, "/games/kata-pipa/answers", { method: "PUT", body: JSON.stringify({ words }) });
