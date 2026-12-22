import { CLEAR_WEATHER, OfficeWeather, weatherOverride } from "@plaza/contracts";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { apiJson } from "../common/http";
import { setWeather } from "./weather";

export const WEATHER_KEY = ["lobby", "weather"] as const;
const EVERY_MS = 5 * 60_000;

/**
 * The weather outside the office, from `GET /api/lobby/weather` every five minutes and on window focus. A failed or
 * missing feed is clear weather, never an error. `?weather=storm` (with optional `&intensity=` and
 * `&wind=`) overrides it for testing and screenshots. The value is also handed to the canvas
 * (`setWeather`), which reads it each frame.
 */
export function useOfficeWeather(): OfficeWeather {
  const override = typeof window === "undefined" ? null : weatherOverride(window.location.search);
  const query = useQuery({
    queryKey: WEATHER_KEY,
    queryFn: async (): Promise<OfficeWeather> => {
      try {
        return await apiJson(OfficeWeather, "/lobby/weather");
      } catch {
        return CLEAR_WEATHER;
      }
    },
    enabled: override === null,
    staleTime: EVERY_MS,
    refetchInterval: EVERY_MS,
    refetchOnWindowFocus: true,
    retry: false,
  });
  const weather = override ?? query.data ?? CLEAR_WEATHER;
  useEffect(() => setWeather(weather), [weather]);
  return weather;
}
