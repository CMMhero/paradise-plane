import { titleDef } from "@plaza/contracts";
import type { PreviewSize } from "./item-preview";
import "./title-plate.css";

/** A title worn under a person's name, on an office name plate. An id this build does not know shows its own words. */
export function TitlePlate({ id, name, size }: { id: string; name: string; size: PreviewSize }) {
  return (
    <span className="tp" data-size={size} data-title-plate={id}>
      <span className="tp-face">
        <span className="tp-name">{name}</span>
        <span className="tp-title">{titleDef(id)?.name ?? id.replace(/-/g, " ")}</span>
      </span>
    </span>
  );
}
