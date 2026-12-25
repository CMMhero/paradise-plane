/** The digest of all card pictures. Written by `apps/server/scripts/cards-art/version.mjs`; a server test keeps it true. */
export const CARD_ART_VERSION = "1e53ce3eb5";

/** A picture's file name with the version behind it: a redrawn picture gets a new address, so no browser shows an old copy. */
export const cardArtFile = (file: string): string => `${encodeURIComponent(file)}?v=${CARD_ART_VERSION}`;
