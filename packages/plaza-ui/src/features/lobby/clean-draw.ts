/**
 * Whether the frame being drawn will be read back: a picture or clip from cinematic mode. Drawing an
 * image of another site (a video's thumbnail on a TV) would taint that canvas and the browser would
 * refuse to save it, so whoever draws one leaves it out then.
 */
let clean = false;
export const drawingClean = (): boolean => clean;
export const setDrawingClean = (on: boolean): void => {
  clean = on;
};
