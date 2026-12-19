export { GRACE_MS, SWALLOW_MS, idleStep, startIdle, type IdleEvent, type IdleState } from "./idle";
export {
  SCREENSAVER_KEY,
  SCREENSAVER_MINUTES,
  SCREENSAVER_OFF,
  idleMsOf,
  parseScreensaver,
  screensaverStore,
  useScreensaverSettings,
  type ScreensaverMinutes,
  type ScreensaverSettings,
} from "./settings";
export { mediaIsPlaying, requestScreensaverPreview, useScreensaver } from "./use-screensaver";
