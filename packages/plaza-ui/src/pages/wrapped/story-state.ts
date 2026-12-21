/** The story's navigation, as a pure reducer: which slide, whether it is paused, whether it was seen to the end. */

export const SLIDE_MS = 5_600;
/** A press longer than this is a hold (pause), not a tap. */
export const HOLD_MS = 220;
/** A horizontal drag longer than this is a swipe. */
export const SWIPE_PX = 48;

export type StoryState = { index: number; count: number; held: boolean; finished: boolean; replays: number };

export type StoryAction =
  | { type: "next" }
  | { type: "prev" }
  | { type: "go"; index: number }
  | { type: "hold"; held: boolean }
  | { type: "replay" };

export const initialStory = (count: number): StoryState => ({
  index: 0,
  count: Math.max(1, count),
  held: false,
  finished: count <= 1,
  replays: 0,
});

const clamp = (index: number, count: number) => Math.min(Math.max(0, index), count - 1);

export function storyReducer(state: StoryState, action: StoryAction): StoryState {
  switch (action.type) {
    case "next": {
      const index = clamp(state.index + 1, state.count);
      return { ...state, index, finished: state.finished || index === state.count - 1 };
    }
    case "prev":
      return { ...state, index: clamp(state.index - 1, state.count) };
    case "go": {
      const index = clamp(action.index, state.count);
      return { ...state, index, finished: state.finished || index === state.count - 1 };
    }
    case "hold":
      return { ...state, held: action.held };
    case "replay":
      return { ...state, index: 0, held: false, replays: state.replays + 1 };
  }
}

/** What a released press means: a tap on the left third goes back, elsewhere forward; a swipe goes its way. */
export function pressIntent(input: {
  dx: number;
  dy: number;
  ms: number;
  x: number;
  width: number;
}): "prev" | "next" | "close" | "none" {
  if (Math.abs(input.dx) >= SWIPE_PX && Math.abs(input.dx) > Math.abs(input.dy)) return input.dx < 0 ? "next" : "prev";
  if (input.dy >= SWIPE_PX * 2 && input.dy > Math.abs(input.dx)) return "close";
  if (input.ms >= HOLD_MS || Math.abs(input.dx) > 10 || Math.abs(input.dy) > 10) return "none";
  return input.x < input.width / 3 ? "prev" : "next";
}

/** Eased count-ups and bars. */
export const easeOutCubic = (t: number) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;
export const easeOutExpo = (t: number) => (t >= 1 ? 1 : 1 - 2 ** (-10 * Math.max(0, t)));
