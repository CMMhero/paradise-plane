import type { GameCard, GameId, GameToday, GamesResponse } from "@plaza/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchGames, GameMoveError, sendMove, type MoveFor } from "../lib/games-api";
import { ACHIEVEMENTS_KEY } from "../lib/streaks-api";

const GAMES_KEY = ["games"] as const;

export function useGames() {
  return useQuery({ queryKey: GAMES_KEY, queryFn: fetchGames });
}

export type CardFor<G extends GameId> = {
  today: Extract<GameToday, { game: G }>;
  stats: GameCard["stats"];
} & Pick<GameCard, "xp" | "pay" | "xp_left">;

/** One game's card from the shared `/api/games` query. */
export function useGame<G extends GameId>(game: G) {
  const query = useGames();
  const card = query.data?.games.find((entry) => entry.today.game === game) as CardFor<G> | undefined;
  return { ...query, card };
}

/** Sends a move and puts the returned card in the cache. A move for a finished day refetches the new puzzle. */
export function useGameMove<G extends GameId>(game: G) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ date, move }: { date: CardFor<G>["today"]["date"]; move: MoveFor[G] }) => sendMove(game, date, move),
    onSuccess: (card) => {
      client.setQueryData<GamesResponse>(GAMES_KEY, (data) =>
        data
          ? {
              // What is left to earn is shared by every game, so all cards take it from this answer.
              games: data.games.map((entry) =>
                entry.today.game === card.today.game ? card : { ...entry, xp_left: card.xp_left },
              ),
            }
          : { games: [card] },
      );
      if (card.today.status === "won" || card.today.status === "lost") {
        void client.invalidateQueries({ queryKey: ACHIEVEMENTS_KEY });
        // A finished game pays level XP and coins and counts for the streak, so those read again.
        for (const queryKey of [["xp"], ["packs"], ["streaks"]]) void client.invalidateQueries({ queryKey });
      }
    },
    onError: (error) => {
      if (error instanceof GameMoveError && (error.code === "day_changed" || error.code === "finished")) {
        void client.invalidateQueries({ queryKey: GAMES_KEY });
      }
    },
  });
}
