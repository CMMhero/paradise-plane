import { z } from "zod";

/**
 * The weather outside the office, as the lobby draws it: rain on the windows, a storm's lightning,
 * fog in the garden, clouds dimming the sun. `GET /api/lobby/weather` serves it; the client asks
 * every ten minutes and falls back to `CLEAR_WEATHER` when the feed is down. Jakarta gets no snow,
 * so there is no snow kind.
 */

export const WEATHER_KINDS = ["clear", "clouds", "fog", "drizzle", "rain", "storm"] as const;
export const WeatherKind = z.enum(WEATHER_KINDS);
export type WeatherKind = z.infer<typeof WeatherKind>;
/** The server's name for the same enum. */
export const OfficeWeatherKind = WeatherKind;
export type OfficeWeatherKind = WeatherKind;

export const OfficeWeather = z.object({
  kind: WeatherKind,
  /** How strong it is, 0 (barely) to 1 (as bad as it gets). */
  intensity: z.number().min(0).max(1),
  /** Wind speed; rain slants and plants lean with it. */
  windKph: z.number().min(0).max(200),
  temperatureC: z.number().min(-20).max(60),
  /** Share of the sky under cloud, 0 to 1. Absent from client-made overrides. */
  cloudCover: z.number().min(0).max(1).optional(),
  /** Daylight at the office coordinates, from the feed. Absent: the client uses office time. */
  isDay: z.boolean().optional(),
  updatedAt: z.iso.datetime(),
});
export type OfficeWeather = z.infer<typeof OfficeWeather>;

export const CLEAR_WEATHER: OfficeWeather = {
  kind: "clear",
  intensity: 0,
  windKph: 6,
  temperatureC: 30,
  updatedAt: "1970-01-01T00:00:00.000Z",
};

/** Typical strength and wind for a kind, for a dev override that names only the kind. */
const TYPICAL: Record<WeatherKind, { intensity: number; windKph: number }> = {
  clear: { intensity: 0, windKph: 6 },
  clouds: { intensity: 0.6, windKph: 10 },
  fog: { intensity: 0.7, windKph: 3 },
  drizzle: { intensity: 0.35, windKph: 8 },
  rain: { intensity: 0.7, windKph: 18 },
  storm: { intensity: 1, windKph: 45 },
};

/**
 * A dev override from a query string (`?weather=storm`, optionally `&intensity=0.4&wind=30`), for
 * testing and screenshots. Null when the query names no known kind.
 */
export function weatherOverride(search: string): OfficeWeather | null {
  const params = new URLSearchParams(search);
  const kind = WeatherKind.safeParse(params.get("weather"));
  if (!kind.success) return null;
  const typical = TYPICAL[kind.data];
  const number = (key: string, fallback: number, max: number) => {
    const value = Number(params.get(key));
    return params.has(key) && Number.isFinite(value) ? Math.min(max, Math.max(0, value)) : fallback;
  };
  return {
    kind: kind.data,
    intensity: number("intensity", typical.intensity, 1),
    windKph: number("wind", typical.windKph, 200),
    temperatureC: 28,
    updatedAt: new Date(0).toISOString(),
  };
}

/** A feed older than this counts as gone: the route answers clear weather instead. */
export const WEATHER_STALE_MS = 2 * 60 * 60_000;
