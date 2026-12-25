import { PACK_ART, type ItemPackKind, type PackCategory, type PackKind } from "@plaza/contracts";
import { packArtUrl } from "../../components/cards/card-art";
import { ParadiseMark } from "../../components/cards/paradise-mark";
import "./pack-cover.css";

/**
 * Whose cover a pack wears: an item pack its kind's, a card pack its set's, else the God Pack's or the Mixed pack's.
 * A set that has no picture yet wears the Mixed one, so a new set never leaves a hole.
 */
export function coverName(kind: PackKind | ItemPackKind, category: PackCategory = null): string {
  if (category && category in PACK_ART) return category;
  return kind in PACK_ART ? kind : "mixed";
}

/**
 * The picture printed on a pack (apps/server/scripts/cards-art/covers): the set's own scene, its lettering and the
 * PARADISE TCG logo. Until it is there the pack shows a quiet plate with the mark. The tier never changes the
 * picture, only the light on it: `.pkc-foil` lies over it in the tier's own way (pack-cover.css). `large` is the
 * opening stage and the dialogs; lists get the small crop. The name is in the picture, so whoever shows a cover
 * names the pack in words for a screen reader.
 */
export function PackCover({
  kind,
  category = null,
  large = false,
}: {
  kind: PackKind | ItemPackKind;
  category?: PackCategory;
  large?: boolean;
}) {
  const name = coverName(kind, category);
  return (
    <span className="pkc" aria-hidden>
      <ParadiseMark fill="currentColor" className="pkc-mark" />
      <img
        // A new picture starts from the plate again.
        key={name}
        className="pkc-picture"
        data-cover={name}
        src={packArtUrl(name, !large) ?? undefined}
        alt=""
        draggable={false}
        loading={large ? "eager" : "lazy"}
        decoding="async"
        // Already in the browser's cache: there is no load to wait for.
        ref={(image) => {
          if (image?.complete && image.naturalWidth) image.dataset.loaded = "";
        }}
        onLoad={(event) => (event.currentTarget.dataset.loaded = "")}
      />
      <span className="pkc-foil" />
    </span>
  );
}
