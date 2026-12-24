const lotDay = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
/** The day a lot was received: "12 Sep 2026". */
export const lotText = (iso: string) => lotDay.format(new Date(`${iso}T00:00:00Z`));

/** 125 seconds is "2:05". */
export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
