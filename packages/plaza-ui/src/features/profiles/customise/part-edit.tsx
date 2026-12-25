import { Pencil } from "lucide-react";
import { Button } from "../../../components/ui/button";
import { Hint } from "../../../components/ui/tooltip";
import { cn } from "../../../lib/utils";
import { PART_LABEL, type StylePart } from "./style-items";

export type EditPart = (part: StylePart) => void;

/** The small pencil on a part of your own profile: opens Customize on that part. With `text` it is a labelled chip. */
export function PartEdit({
  part,
  onEdit,
  text,
  className,
}: {
  part: StylePart;
  onEdit: EditPart;
  text?: string;
  className?: string;
}) {
  const label = `Change ${PART_LABEL[part].toLowerCase()}`;
  const button = (
    <Button
      type="button"
      variant="outline"
      size={text ? "sm" : "icon-sm"}
      aria-label={label}
      data-edit-part={part}
      onClick={() => onEdit(part)}
      className={cn(
        "rounded-full border-subtle bg-surface-1 text-secondary shadow-raised-100 hover:text-primary",
        // The pencil stays small to look at; on touch its hit area is 44px all the same.
        text
          ? "h-7 gap-1 px-2.5 text-12 pointer-coarse:h-9"
          : "relative size-6 min-w-0 p-0 max-sm:size-7 max-sm:min-w-0 [&_svg]:size-3 pointer-coarse:size-7 pointer-coarse:after:absolute pointer-coarse:after:-inset-2",
        className,
      )}
    >
      <Pencil aria-hidden /> {text}
    </Button>
  );
  return text ? button : <Hint label={label}>{button}</Hint>;
}
