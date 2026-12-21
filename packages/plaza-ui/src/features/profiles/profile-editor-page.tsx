import {
  BANNER_GRADIENTS,
  BannerGradient,
  BIO_MAX,
  CARD_BLOCKS,
  HEADLINE_MAX,
  hueColours,
  LINK_LABEL_MAX,
  LINK_URL_MAX,
  LINKS_MAX,
  PROFILE_ACCENTS,
  PROFILE_BANNER_LABEL,
  PROFILE_BLOCK_LABEL,
  PROFILE_CARD_STYLE_LABEL,
  ProfileAccent,
  ProfileCardStyle,
  ProfileLayout,
  ProfileSettings,
  iconHostOf,
  SafeUrl,
  SECTION_SPANS,
  snapSpan,
  socialAccount,
  SOCIAL_PLATFORMS,
  type BentoKey,
  type OwnProfile,
  type ProfileBanner,
  type ProfileBlock,
  type ProfileLink,
  type ProfileTheme,
  type ProfileView,
} from "@plaza/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Copy,
  Download,
  ExternalLink,
  Link2,
  Minus,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { useId, useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router";
import { Button } from "../../components/ui/button";
import { Checkbox } from "../../components/ui/checkbox";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { RadioGroup, RadioGroupItem } from "../../components/ui/radio-group";
import { Slider } from "../../components/ui/slider";
import { Textarea } from "../../components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "../../components/ui/toggle-group";
import { Hint } from "../../components/ui/tooltip";
import { usePlazaLocation } from "../../plaza-context";
import { ApiError } from "../common/http";
import { useOwnStyles } from "../../components/cosmetics";
import { ProfileCard, ProfileFace, PublicBadge } from "./profile-card";
import {
  forAudience,
  identityFacts,
  initialDraft,
  previewOf,
  resetDraft,
  settingsOf,
  type Audience,
} from "./profile-draft";
import {
  fetchOwnProfile,
  fetchProfile,
  OWN_PROFILE_KEY,
  profileErrorText,
  profileKey,
  publishProfile,
  saveProfile,
  unpublishProfile,
} from "./profiles-api";
import { QrCode, qrSvgFile } from "./qr-code";
import { Skeleton } from "../../components/ui/skeleton";

const WHEN = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" });
const LAYOUT_LABEL: Record<ProfileLayout, string> = { card: "Card", minimal: "Minimal", bold: "Bold" };

const errorText = (error: unknown) => profileErrorText(error instanceof ApiError ? error.code : null);

function EditorCard({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section className="flex flex-col gap-4 rounded-xl bg-layer-1 p-4 sm:p-5" aria-labelledby={id}>
      <h2 id={id} className="text-16 font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <ToggleGroup
      type="single"
      aria-label={label}
      value={value}
      onValueChange={(next) => next && onChange(next as T)}
      className={`flex w-fit max-w-full flex-wrap gap-0.5 rounded-lg border bg-layer-2 p-0.5 ${className ?? ""}`}
    >
      {options.map((option) => (
        <ToggleGroupItem
          key={option.value}
          value={option.value}
          className="h-auto min-h-8 flex-none rounded-md px-3 whitespace-nowrap text-secondary hover:bg-transparent hover:text-primary data-[state=on]:bg-layer-1 data-[state=on]:text-primary data-[state=on]:shadow-raised-100 data-[state=on]:hover:bg-layer-1 max-sm:h-auto"
        >
          {option.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

/** The address is the Space display name as a slug: shown here, changed in Space. */
function AddressCard({ own }: { own: OwnProfile }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-14 font-medium">Address</span>
      <p className="text-14 text-secondary">
        {own.slug ? (
          <>
            Made from your Space display name <span className="font-medium text-primary">{own.display_name}</span>.
            Change the display name in Space and the address follows; the old one keeps pointing here.
          </>
        ) : (
          "Your address is being set up from your Space display name."
        )}
      </p>
    </div>
  );
}

function ShareCard({ own }: { own: OwnProfile }) {
  const client = useQueryClient();
  const [copied, setCopied] = useState(false);
  const toggle = useMutation({
    mutationFn: () => (own.is_public ? unpublishProfile() : publishProfile()),
    onSuccess: (data) => {
      client.setQueryData(OWN_PROFILE_KEY, data);
      void client.invalidateQueries({ queryKey: ["profiles", "view"] });
    },
  });
  const url = own.share_url;
  const download = () => {
    if (!url) return;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([qrSvgFile(url)], { type: "image/svg+xml" }));
    link.download = `profile-${own.slug}-qr.svg`;
    link.click();
    URL.revokeObjectURL(link.href);
  };
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <PublicBadge isPublic={own.is_public} />
        <Button
          variant={own.is_public ? "outline" : "default"}
          disabled={toggle.isPending || (!own.is_public && (!own.slug || own.hold !== null))}
          onClick={() => toggle.mutate()}
        >
          {own.is_public ? "Make it colleagues only" : "Make it public"}
        </Button>
      </div>
      <p className="text-12 text-secondary">
        {own.is_public
          ? own.public_chosen
            ? "Anyone with the link can see what you switched on below."
            : "Every member's page is public by default. Anyone with the link sees only what you switched on below; you can make it colleagues only."
          : "Only colleagues signed in to Space can see your page."}
      </p>
      {own.hold && (
        <p className="rounded-lg bg-danger-primary/10 p-3 text-14" role="status">
          An admin unpublished your page on {WHEN.format(new Date(own.hold.at))}: {own.hold.reason}. An admin has to
          allow publishing again.
        </p>
      )}
      {toggle.isError && (
        <p className="text-14 text-danger-primary" role="alert">
          {errorText(toggle.error)}
        </p>
      )}
      {url && (
        <div className="flex flex-wrap items-start gap-4">
          <QrCode text={url} label={`QR code for ${url}`} className="size-28 rounded-lg border" />
          <div className="flex min-w-0 flex-col gap-2">
            <code className="rounded-md bg-layer-2 px-2 py-1 text-14 break-all">{url}</code>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  void navigator.clipboard?.writeText(url).then(() => setCopied(true));
                }}
              >
                {copied ? <Check aria-hidden /> : <Copy aria-hidden />} {copied ? "Copied" : "Copy link"}
              </Button>
              <Button variant="outline" size="sm" asChild>
                <a href={url} target="_blank" rel="noopener noreferrer">
                  <ExternalLink aria-hidden /> Open in new tab
                </a>
              </Button>
              <Button variant="outline" size="sm" onClick={download}>
                <Download aria-hidden /> QR (SVG)
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Under a link: what's wrong with the address, or which social account it is. */
function LinkHint({ id, url, parsed }: { id: string; url: string; parsed: ReturnType<typeof SafeUrl.safeParse> }) {
  if (url !== "" && !parsed.success)
    return (
      <p id={id} className="text-12 text-danger-primary">
        {parsed.error.issues[0]?.message}
      </p>
    );
  const social = parsed.success ? socialAccount(parsed.data) : null;
  return (
    <p id={id} className="text-12 text-secondary">
      {social ? `Shows as ${social.username} on ${SOCIAL_PLATFORMS[social.platform]}` : ""}
    </p>
  );
}

/** The site's own icon beside a link once Plaza has it (saving a link fetches it), else a plain link glyph. */
function LinkFavicon({ url, icons }: { url: string; icons: Record<string, string> }) {
  const host = iconHostOf(url);
  const src = host ? icons[host] : undefined;
  return src ? (
    <img src={src} alt="" className="size-5 shrink-0 rounded-sm object-contain" />
  ) : (
    <Link2 className="size-5 shrink-0 text-tertiary" aria-hidden />
  );
}

function LinksEditor({
  links,
  icons,
  onChange,
}: {
  links: ProfileLink[];
  icons: Record<string, string>;
  onChange: (links: ProfileLink[]) => void;
}) {
  const id = useId();
  const set = (index: number, patch: Partial<ProfileLink>) =>
    onChange(links.map((link, at) => (at === index ? { ...link, ...patch } : link)));
  const move = (index: number, by: -1 | 1) => {
    const next = [...links];
    [next[index], next[index + by]] = [next[index + by]!, next[index]!];
    onChange(next);
  };
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-14 font-medium">Links</legend>
      <ol className="flex flex-col gap-2">
        {links.map((link, index) => {
          const urlOk = SafeUrl.safeParse(link.url);
          return (
            <li key={index} className="flex flex-col gap-1 rounded-lg bg-layer-2 p-2">
              <div className="flex flex-wrap items-center gap-2">
                <LinkFavicon url={link.url} icons={icons} />
                <Input
                  aria-label={`Link ${index + 1} label`}
                  placeholder="Label"
                  value={link.label}
                  maxLength={LINK_LABEL_MAX}
                  onChange={(event) => set(index, { label: event.target.value })}
                  className="w-40 flex-1"
                />
                <Input
                  aria-label={`Link ${index + 1} address`}
                  placeholder="https://"
                  type="url"
                  inputMode="url"
                  value={link.url}
                  maxLength={LINK_URL_MAX}
                  aria-invalid={link.url !== "" && !urlOk.success}
                  aria-describedby={`${id}-${index}-error`}
                  onChange={(event) => set(index, { url: event.target.value })}
                  className="w-56 flex-[2]"
                />
                <div className="flex gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={index === 0}
                    aria-label={`Move link ${index + 1} up`}
                    onClick={() => move(index, -1)}
                  >
                    <ArrowUp />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={index === links.length - 1}
                    aria-label={`Move link ${index + 1} down`}
                    onClick={() => move(index, 1)}
                  >
                    <ArrowDown />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove link ${index + 1}`}
                    onClick={() => onChange(links.filter((_, at) => at !== index))}
                  >
                    <Trash2 />
                  </Button>
                </div>
              </div>
              <LinkHint id={`${id}-${index}-error`} url={link.url} parsed={urlOk} />
            </li>
          );
        })}
      </ol>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="self-start"
        disabled={links.length >= LINKS_MAX}
        onClick={() => onChange([...links, { label: "", url: "https://" }])}
      >
        <Plus aria-hidden /> Add link
      </Button>
    </fieldset>
  );
}

const isCard = (key: ProfileBlock["key"]): key is BentoKey => (CARD_BLOCKS as readonly string[]).includes(key);

/** Width in grid cells, snapped into the card's range. Cards on one row grow to fill it, so the page has no holes. */
function WidthStepper({ block, onChange }: { block: ProfileBlock & { key: BentoKey }; onChange: (w: number) => void }) {
  const { min, max } = SECTION_SPANS[block.key];
  const w = snapSpan(block.key, block.w);
  const label = PROFILE_BLOCK_LABEL[block.key];
  return (
    <div className="flex items-center gap-0.5" role="group" aria-label={`${label} width`}>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        disabled={w <= min}
        aria-label={`Narrower ${label}`}
        onClick={() => onChange(w - 1)}
      >
        <Minus />
      </Button>
      <span className="w-10 text-center text-12 text-secondary tabular-nums" aria-live="polite">
        {w} of 4
      </span>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        disabled={w >= max}
        aria-label={`Wider ${label}`}
        onClick={() => onChange(w + 1)}
      >
        <Plus />
      </Button>
    </div>
  );
}

function BlocksEditor({ blocks, onChange }: { blocks: ProfileBlock[]; onChange: (blocks: ProfileBlock[]) => void }) {
  const move = (index: number, by: -1 | 1) => {
    const next = [...blocks];
    [next[index], next[index + by]] = [next[index + by]!, next[index]!];
    onChange(next);
  };
  const resize = (index: number, w: number) =>
    onChange(blocks.map((other, at) => (at === index ? { ...other, w } : other)));
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 flex w-full items-baseline justify-between text-14 font-medium">
        Blocks{" "}
        <span className="text-12 font-regular text-secondary">
          Tick to show publicly. Order and width snap to a grid.
        </span>
      </legend>
      <ol className="flex flex-col gap-1">
        {blocks.map((block, index) => (
          <li key={block.key} className="flex flex-wrap items-center gap-1 rounded-lg bg-layer-2 px-3 py-1">
            <Label className="flex-1 text-14 leading-normal font-regular">
              <Checkbox
                checked={block.on}
                onCheckedChange={(value) =>
                  onChange(blocks.map((other, at) => (at === index ? { ...other, on: value === true } : other)))
                }
              />
              {PROFILE_BLOCK_LABEL[block.key]}
            </Label>
            {isCard(block.key) && (
              <WidthStepper block={block as ProfileBlock & { key: BentoKey }} onChange={(w) => resize(index, w)} />
            )}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={index === 0}
              aria-label={`Move ${PROFILE_BLOCK_LABEL[block.key]} up`}
              onClick={() => move(index, -1)}
            >
              <ArrowUp />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={index === blocks.length - 1}
              aria-label={`Move ${PROFILE_BLOCK_LABEL[block.key]} down`}
              onClick={() => move(index, 1)}
            >
              <ArrowDown />
            </Button>
          </li>
        ))}
      </ol>
    </fieldset>
  );
}

/** Space owns name, photo, email, division and departments, so they show here read-only. */
function SpaceInfo({ view, onReset }: { view: ProfileView; onReset: () => void }) {
  return (
    <EditorCard title="From Space">
      <div className="flex items-center gap-3">
        <ProfileFace name={view.name} url={view.avatar_url} colour="var(--bg-accent-primary)" />
        <div className="flex min-w-0 flex-col">
          <span className="font-medium break-words">{view.name}</span>
          <span className="text-14 break-words text-secondary">
            {identityFacts(view).join(" · ") || "No placement yet"}
          </span>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onReset}>
          <RotateCcw aria-hidden /> Reset to my Space info
        </Button>
        <Button asChild variant="ghost" size="sm">
          <a href="/profile">
            Edit in Space <ExternalLink aria-hidden />
          </a>
        </Button>
      </div>
    </EditorCard>
  );
}

const BANNER_KINDS = [
  "auto",
  "accent",
  "solid",
  "gradient",
  "space_cover",
] as const satisfies readonly ProfileBanner["kind"][];

/** Accent (the six colours or any hue), banner, card surface and layout. Colours only from the tables. */
function ThemeControls({
  draft,
  patch,
  coverAvailable,
}: {
  draft: ProfileSettings;
  patch: (value: Partial<ProfileSettings>) => void;
  coverAvailable: boolean;
}) {
  const theme = draft.theme;
  const setTheme = (value: Partial<ProfileTheme>) => patch({ theme: { ...theme, ...value } });
  const hue = theme.hue ?? 0;
  const swatch = (accent: ProfileAccent) =>
    accent === "kustom"
      ? `conic-gradient(${[0, 60, 120, 180, 240, 300, 360].map((h) => hueColours(h).color).join(", ")})`
      : PROFILE_ACCENTS[accent].color;
  const gradient = theme.banner.kind === "gradient" ? theme.banner.preset : null;
  return (
    <div className="flex flex-col gap-5">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-14 font-medium">Accent</legend>
        <RadioGroup
          aria-label="Accent"
          value={draft.accent}
          onValueChange={(next) => {
            const accent = next as ProfileAccent;
            if (accent === "kustom" && theme.hue === null) patch({ accent, theme: { ...theme, hue: 200 } });
            else patch({ accent });
          }}
          className="flex flex-wrap gap-2"
        >
          {ProfileAccent.options.map((accent) => (
            <RadioGroupItem
              key={accent}
              value={accent}
              aria-label={PROFILE_ACCENTS[accent].label}
              className="size-9 rounded-full border-2 border-subtle data-[state=checked]:border-subtle data-[state=checked]:ring-3 data-[state=checked]:ring-accent-strong *:hidden"
              style={{ background: swatch(accent) }}
            />
          ))}
        </RadioGroup>
        {draft.accent === "kustom" && (
          <div className="flex items-center gap-3 text-14">
            <span aria-hidden>Hue</span>
            <Slider
              min={0}
              max={359}
              value={[hue]}
              onValueChange={([next]) => setTheme({ hue: next ?? 0 })}
              aria-label="Hue"
              className="flex-1"
              rangeClassName="bg-(--slider-accent)"
              style={{ "--slider-accent": hueColours(hue).color } as CSSProperties}
            />
            <span className="w-8 text-right text-12 text-secondary tabular-nums">{hue}°</span>
          </div>
        )}
      </fieldset>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-14 font-medium">Banner</legend>
        <Segmented
          label="Banner"
          value={theme.banner.kind}
          options={BANNER_KINDS.map((kind) => ({ value: kind, label: PROFILE_BANNER_LABEL[kind] }))}
          onChange={(kind) =>
            setTheme({ banner: kind === "gradient" ? { kind, preset: gradient ?? "senja" } : { kind } })
          }
          className="flex-wrap self-start"
        />
        {theme.banner.kind === "gradient" && (
          <RadioGroup
            aria-label="Gradient"
            value={gradient ?? ""}
            onValueChange={(next) => setTheme({ banner: { kind: "gradient", preset: next as BannerGradient } })}
            className="flex flex-wrap gap-2"
          >
            {BannerGradient.options.map((preset) => (
              <Hint key={preset} label={BANNER_GRADIENTS[preset].label}>
                {/* The tooltip trigger sets data-state, which the radio item uses for checked: a wrapper keeps them apart. */}
                <span className="inline-flex">
                  <RadioGroupItem
                    value={preset}
                    aria-label={BANNER_GRADIENTS[preset].label}
                    className="h-9 w-14 rounded-lg border-2 border-subtle data-[state=checked]:border-subtle data-[state=checked]:ring-3 data-[state=checked]:ring-accent-strong *:hidden"
                    style={{ background: `linear-gradient(135deg, ${BANNER_GRADIENTS[preset].stops.join(", ")})` }}
                  />
                </span>
              </Hint>
            ))}
          </RadioGroup>
        )}
        <p className="text-12 text-secondary">
          {theme.banner.kind === "auto" || theme.banner.kind === "space_cover"
            ? coverAvailable
              ? "Shows your Space cover photo. Change the photo in Space's profile settings."
              : "You have no Space cover photo yet, so the accent shows. Add one in Space's profile settings."
            : "Your Space profile cover shows this banner too."}
        </p>
      </fieldset>
      <div className="flex flex-wrap gap-5">
        <div className="flex flex-col gap-2">
          <span className="text-14 font-medium">Cards</span>
          <Segmented
            label="Cards"
            value={theme.card}
            options={ProfileCardStyle.options.map((card) => ({ value: card, label: PROFILE_CARD_STYLE_LABEL[card] }))}
            onChange={(card) => setTheme({ card })}
          />
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-14 font-medium">Layout</span>
          <Segmented
            label="Layout"
            value={draft.layout}
            options={ProfileLayout.options.map((layout) => ({ value: layout, label: LAYOUT_LABEL[layout] }))}
            onChange={(layout) => patch({ layout })}
          />
        </div>
      </div>
    </div>
  );
}

function SettingsForm({
  draft,
  setDraft,
  own,
  view,
}: {
  draft: ProfileSettings;
  setDraft: (update: (current: ProfileSettings) => ProfileSettings) => void;
  own: OwnProfile;
  view: ProfileView;
}) {
  const id = useId();
  const client = useQueryClient();
  // "Saved" shows until the draft changes again: it is the draft the last save succeeded with.
  const [savedDraft, setSavedDraft] = useState<ProfileSettings | null>(null);
  const saved = savedDraft === draft;
  const parsed = ProfileSettings.safeParse(draft);
  const dirty = JSON.stringify(draft) !== JSON.stringify(settingsOf(own));
  const save = useMutation({
    mutationFn: () => saveProfile(ProfileSettings.parse(draft)),
    onSuccess: (data) => {
      client.setQueryData(OWN_PROFILE_KEY, data);
      void client.invalidateQueries({ queryKey: ["profiles", "view"] });
      setSavedDraft(draft);
    },
  });
  const patch = (value: Partial<ProfileSettings>) => setDraft((current) => ({ ...current, ...value }));
  return (
    <div className="flex flex-col gap-4">
      <SpaceInfo view={view} onReset={() => setDraft((current) => resetDraft(current, view))} />
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (parsed.success) save.mutate();
        }}
      >
        <EditorCard title="Your page">
          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${id}-headline`} className="block text-14">
                Headline
              </Label>
              <Input
                id={`${id}-headline`}
                value={draft.headline}
                maxLength={HEADLINE_MAX}
                placeholder="Logistics Supervisor"
                onChange={(event) => patch({ headline: event.target.value })}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${id}-bio`} className="block text-14">
                Bio
              </Label>
              <Textarea
                id={`${id}-bio`}
                value={draft.bio}
                maxLength={BIO_MAX}
                rows={3}
                aria-describedby={`${id}-bio-count`}
                onChange={(event) => patch({ bio: event.target.value })}
              />
              <p id={`${id}-bio-count`} className="text-12 text-secondary tabular-nums">
                {draft.bio.length} of {BIO_MAX}
              </p>
            </div>
            <LinksEditor links={draft.links} icons={view.link_icons} onChange={(links) => patch({ links })} />
          </div>
        </EditorCard>
        <EditorCard title="Look">
          <ThemeControls draft={draft} patch={patch} coverAvailable={view.cover_url !== null} />
        </EditorCard>
        <EditorCard title="Show">
          <BlocksEditor blocks={draft.blocks} onChange={(blocks) => patch({ blocks })} />
          <Label className="text-14 leading-normal font-regular">
            <Checkbox checked={draft.indexable} onCheckedChange={(value) => patch({ indexable: value === true })} />
            Let search engines list my public page
          </Label>
        </EditorCard>
        <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-3 rounded-xl bg-layer-1 p-3">
          <Button type="submit" disabled={!parsed.success || !dirty || save.isPending}>
            Save page
          </Button>
          {!parsed.success && (
            <span className="text-14 text-danger-primary">
              {parsed.error.issues[0]?.message ?? "Check the fields."}
            </span>
          )}
          {parsed.success && dirty && <span className="text-14 text-secondary">Unsaved changes</span>}
          {saved && !dirty && (
            <span className="text-14 text-success-primary" role="status">
              Saved
            </span>
          )}
          {save.isError && (
            <span className="text-14 text-danger-primary" role="alert">
              {errorText(save.error)}
            </span>
          )}
        </div>
      </form>
      <EditorCard title="Public page">
        <AddressCard own={own} />
        <ShareCard own={own} />
      </EditorCard>
    </div>
  );
}

const AUDIENCES = [
  { value: "colleagues", label: "In Space" },
  { value: "public", label: "Public" },
] as const satisfies readonly { value: Audience; label: string }[];

/** The card as it would look after saving, from the draft and the same component as the real page. */
function Preview({
  view,
  draft,
  own,
  audience,
  onAudience,
}: {
  view: ProfileView;
  draft: ProfileSettings;
  own: OwnProfile;
  audience: Audience;
  onAudience: (audience: Audience) => void;
}) {
  const shown = forAudience(previewOf(view, draft, own), audience);
  const styles = useOwnStyles(own.sub);
  return (
    <div className="flex flex-col gap-3" aria-label="Preview" role="region">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-14 font-semibold">Preview</h2>
        <Segmented label="Preview as" value={audience} options={AUDIENCES} onChange={onAudience} />
      </div>
      <ProfileCard view={shown} showEmpty={audience !== "public"} styles={audience === "public" ? undefined : styles} />
      {audience === "public" && !own.is_public && (
        <p className="text-12 text-secondary">Not published yet, so nobody outside Space can see this.</p>
      )}
    </div>
  );
}

const VIEWS = [
  { value: "edit", label: "Edit" },
  { value: "preview", label: "Preview" },
] as const;

function Editor({ own, view }: { own: OwnProfile; view: ProfileView }) {
  const [draft, setDraft] = useState<ProfileSettings>(() => initialDraft(own, view));
  const [audience, setAudience] = useState<Audience>("colleagues");
  const [pane, setPane] = useState<(typeof VIEWS)[number]["value"]>("edit");
  return (
    <div className="flex flex-col gap-4">
      <div className="sticky top-0 z-20 bg-surface-1 py-1 lg:hidden">
        <Segmented label="Editor view" value={pane} options={VIEWS} onChange={setPane} className="w-full" />
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]">
        <div className={pane === "edit" ? "" : "hidden lg:block"}>
          <SettingsForm draft={draft} setDraft={setDraft} own={own} view={view} />
        </div>
        <div className={`${pane === "preview" ? "" : "hidden lg:block"} lg:sticky lg:top-4`}>
          <Preview view={view} draft={draft} own={own} audience={audience} onAudience={setAudience} />
        </div>
      </div>
    </div>
  );
}

/** `/profile/edit`: the page form next to a live preview of the card. */
export function ProfileEditorPage() {
  const { href } = usePlazaLocation();
  const own = useQuery({ queryKey: OWN_PROFILE_KEY, queryFn: fetchOwnProfile });
  const sub = own.data?.sub;
  const view = useQuery({
    queryKey: profileKey(sub ?? ""),
    queryFn: () => fetchProfile(sub!),
    enabled: sub !== undefined,
  });
  const failed = own.isError || view.isError;
  return (
    <section className="flex flex-col gap-4">
      <header className="flex flex-col gap-2">
        <Link
          to={href("/profile")}
          className="inline-flex items-center gap-1 self-start text-14 text-secondary hover:text-primary"
        >
          <ArrowLeft className="size-4" aria-hidden /> Profile
        </Link>
        <h1 className="text-24 font-semibold tracking-tight">Edit your page</h1>
      </header>
      {!failed && !(own.data && view.data) && <Skeleton className="h-64 rounded-xl bg-layer-1" aria-label="Loading" />}
      {failed && <p className="text-14 text-danger-primary">Could not load your profile.</p>}
      {own.data && view.data && <Editor own={own.data} view={view.data} />}
    </section>
  );
}
