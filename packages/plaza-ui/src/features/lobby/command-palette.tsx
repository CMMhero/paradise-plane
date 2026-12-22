import { cn } from "../../lib/utils";
import type { Suggestion } from "./chat-commands";

type Props = {
  id: string;
  suggestions: readonly Suggestion[];
  active: number;
  onPick: (suggestion: Suggestion) => void;
  onHover: (index: number) => void;
};

export const optionId = (listId: string, index: number) => `${listId}-${index}`;

/**
 * The slash-command palette above the chat box: commands, then people or rooms as the command
 * needs them. The input keeps focus (combobox pattern); rows are 44px on touch and never take
 * focus on tap, so the phone keyboard stays up.
 */
export function CommandPalette({ id, suggestions, active, onPick, onHover }: Props) {
  if (suggestions.length === 0) return null;
  return (
    <ul
      id={id}
      role="listbox"
      aria-label="Commands"
      className="absolute right-0 bottom-full left-0 z-10 mb-2 max-h-64 overflow-y-auto rounded-lg bg-surface-1 p-1 shadow-overlay-200"
    >
      {suggestions.map((suggestion, index) => (
        <li
          key={suggestion.key}
          id={optionId(id, index)}
          role="option"
          aria-selected={index === active}
          className={cn(
            "flex min-h-9 cursor-pointer flex-col justify-center rounded-md px-2 py-1 pointer-coarse:min-h-11",
            index === active && "bg-layer-1-hover",
          )}
          // Keep focus in the input: a tap must not close the phone keyboard.
          onMouseDown={(event) => event.preventDefault()}
          onPointerEnter={() => onHover(index)}
          onClick={() => onPick(suggestion)}
        >
          <span className="truncate font-mono text-13">{suggestion.label}</span>
          {suggestion.detail && <span className="truncate text-12 text-secondary">{suggestion.detail}</span>}
        </li>
      ))}
    </ul>
  );
}
