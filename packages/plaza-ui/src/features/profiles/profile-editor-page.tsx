import {
  BIO_MAX,
  HANDLE_MAX,
  HANDLE_PROBLEM_TEXT,
  handleProblem,
  HEADLINE_MAX,
  LINK_LABEL_MAX,
  LINK_URL_MAX,
  LINKS_MAX,
  PROFILE_ACCENTS,
  PROFILE_BLOCK_LABEL,
  ProfileAccent,
  ProfileLayout,
  ProfileSettings,
  SafeUrl,
  type OwnProfile,
  type ProfileBlock,
  type ProfileLink,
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
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { useEffect, useId, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { Button } from "../../components/ui/button";
import { cn } from "../../lib/utils";
import { usePlazaLocation } from "../../plaza-context";
import { fieldClass } from "../common/work-item-select";
import { ApiError } from "../common/http";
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
  saveHandle,
  saveProfile,
  unpublishProfile,
} from "./profiles-api";
import { QrCode, qrSvgFile } from "./qr-code";

const WHEN = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" });
/** Space's accent for native checkboxes and radios; its theme has no `accent-*` colour utility. */
const CHECK_STYLE = { accentColor: "var(--background-color-accent-primary)" } as const;
const LAYOUT_LABEL: Record<ProfileLayout, string> = { card: "Card", minimal: "Minimal", bold: "Bold" };

const errorText = (error: unknown) => profileErrorText(error instanceof ApiError ? error.code : null);

function Card({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section className="flex flex-col gap-4 rounded-xl border bg-layer-1 p-4 sm:p-5" aria-labelledby={id}>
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
    <div
      role="radiogroup"
      aria-label={label}
      className={`inline-flex rounded-lg border bg-layer-2 p-0.5 ${className ?? ""}`}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          onClick={() => onChange(option.value)}
          className={`min-h-8 flex-1 rounded-md px-3 text-14 font-medium whitespace-nowrap focus-visible:ring-3 focus-visible:ring-accent-strong/50 focus-visible:outline-none ${
            value === option.value ? "bg-layer-1 shadow-raised-100" : "text-secondary hover:text-primary"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function HandleCard({ own }: { own: OwnProfile }) {
  const id = useId();
  const client = useQueryClient();
  const [value, setValue] = useState(own.handle ?? "");
  const wanted = value.trim().toLowerCase();
  const problem = wanted ? handleProblem(wanted, own.reserved) : null;
  const save = useMutation({
    mutationFn: () => saveHandle(wanted),
    onSuccess: (data) => {
      client.setQueryData(OWN_PROFILE_KEY, data);
      void client.invalidateQueries({ queryKey: ["profiles", "view"] });
    },
  });
  const unchanged = wanted === (own.handle ?? "");
  const locked = own.handle_change_at !== null;
  const hintClass = problem ? "text-12 text-danger-primary" : "text-12 text-secondary";
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (!problem && !unchanged && wanted) save.mutate();
      }}
    >
      <label htmlFor={id} className="text-14 font-medium">
        Handle
      </label>
      <div className="flex items-center gap-2">
        <span className="text-14 text-secondary" aria-hidden>
          @
        </span>
        <input
          id={id}
          value={value}
          maxLength={HANDLE_MAX}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          aria-invalid={problem !== null}
          aria-describedby={`${id}-hint`}
          disabled={locked}
          onChange={(event) => setValue(event.target.value)}
          className={cn(fieldClass, "min-w-0 flex-1")}
        />
        <Button type="submit" disabled={locked || unchanged || !wanted || problem !== null || save.isPending}>
          {own.handle ? "Change" : "Save"}
        </Button>
      </div>
      <p id={`${id}-hint`} className={hintClass}>
        {problem
          ? HANDLE_PROBLEM_TEXT[problem]
          : locked
            ? `You can change it again after ${WHEN.format(new Date(own.handle_change_at!))}.`
            : "Lowercase letters, digits, dots, dashes and underscores. One change a week."}
      </p>
      {save.isError && (
        <p className="text-14 text-danger-primary" role="alert">
          {errorText(save.error)}
        </p>
      )}
    </form>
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
    link.download = `profile-${own.handle}-qr.svg`;
    link.click();
    URL.revokeObjectURL(link.href);
  };
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <PublicBadge isPublic={own.is_public} />
        <Button
          variant={own.is_public ? "outline" : "default"}
          disabled={toggle.isPending || (!own.is_public && (!own.handle || own.hold !== null))}
          onClick={() => toggle.mutate()}
        >
          {own.is_public ? "Make it colleagues only" : "Make it public"}
        </Button>
        {!own.handle && <span className="text-14 text-secondary">Pick a handle first.</span>}
      </div>
      {own.hold && (
        <p className="rounded-lg border border-danger-strong/40 bg-danger-primary/10 p-3 text-14" role="status">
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

function LinksEditor({ links, onChange }: { links: ProfileLink[]; onChange: (links: ProfileLink[]) => void }) {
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
            <li key={index} className="flex flex-col gap-1 rounded-lg border bg-surface-1 p-2">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  aria-label={`Link ${index + 1} label`}
                  placeholder="Label"
                  value={link.label}
                  maxLength={LINK_LABEL_MAX}
                  onChange={(event) => set(index, { label: event.target.value })}
                  className={cn(fieldClass, "w-40 flex-1")}
                />
                <input
                  aria-label={`Link ${index + 1} address`}
                  placeholder="https://"
                  type="url"
                  inputMode="url"
                  value={link.url}
                  maxLength={LINK_URL_MAX}
                  aria-invalid={link.url !== "" && !urlOk.success}
                  aria-describedby={`${id}-${index}-error`}
                  onChange={(event) => set(index, { url: event.target.value })}
                  className={cn(fieldClass, "w-56 flex-[2]")}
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
              <p id={`${id}-${index}-error`} className="text-12 text-danger-primary">
                {link.url !== "" && !urlOk.success ? urlOk.error.issues[0]?.message : ""}
              </p>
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

function BlocksEditor({ blocks, onChange }: { blocks: ProfileBlock[]; onChange: (blocks: ProfileBlock[]) => void }) {
  const move = (index: number, by: -1 | 1) => {
    const next = [...blocks];
    [next[index], next[index + by]] = [next[index + by]!, next[index]!];
    onChange(next);
  };
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 flex w-full items-baseline justify-between text-14 font-medium">
        Blocks <span className="text-12 font-regular text-secondary">Tick to show publicly</span>
      </legend>
      <ol className="flex flex-col gap-1">
        {blocks.map((block, index) => (
          <li key={block.key} className="flex items-center gap-1 rounded-lg border bg-surface-1 px-3 py-1">
            <label className="flex flex-1 items-center gap-2 text-14">
              <input
                type="checkbox"
                className="size-4"
                style={CHECK_STYLE}
                checked={block.on}
                onChange={(event) =>
                  onChange(blocks.map((other, at) => (at === index ? { ...other, on: event.target.checked } : other)))
                }
              />
              {PROFILE_BLOCK_LABEL[block.key]}
            </label>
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
    <Card title="From Space">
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
    </Card>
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
  const [saved, setSaved] = useState(false);
  useEffect(() => setSaved(false), [draft]);
  const parsed = ProfileSettings.safeParse(draft);
  const dirty = JSON.stringify(draft) !== JSON.stringify(settingsOf(own));
  const save = useMutation({
    mutationFn: () => saveProfile(ProfileSettings.parse(draft)),
    onSuccess: (data) => {
      client.setQueryData(OWN_PROFILE_KEY, data);
      void client.invalidateQueries({ queryKey: ["profiles", "view"] });
      setSaved(true);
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
        <Card title="Your page">
          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${id}-headline`} className="text-14 font-medium">
                Headline
              </label>
              <input
                id={`${id}-headline`}
                value={draft.headline}
                maxLength={HEADLINE_MAX}
                placeholder="Logistics Supervisor"
                onChange={(event) => patch({ headline: event.target.value })}
                className={fieldClass}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${id}-bio`} className="text-14 font-medium">
                Bio
              </label>
              <textarea
                id={`${id}-bio`}
                value={draft.bio}
                maxLength={BIO_MAX}
                rows={3}
                aria-describedby={`${id}-bio-count`}
                onChange={(event) => patch({ bio: event.target.value })}
                className="w-full rounded-lg border bg-surface-1 px-3 py-2 text-14 outline-none focus-visible:ring-3 focus-visible:ring-accent-strong/50"
              />
              <p id={`${id}-bio-count`} className="text-12 text-secondary tabular-nums">
                {draft.bio.length} of {BIO_MAX}
              </p>
            </div>
            <LinksEditor links={draft.links} onChange={(links) => patch({ links })} />
          </div>
        </Card>
        <Card title="Look">
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-14 font-medium">Accent</legend>
            <div className="flex flex-wrap gap-2">
              {ProfileAccent.options.map((accent) => (
                <label key={accent} className="cursor-pointer">
                  <input
                    type="radio"
                    name={`${id}-accent`}
                    value={accent}
                    checked={draft.accent === accent}
                    onChange={() => patch({ accent })}
                    className="peer sr-only"
                  />
                  <span
                    className="block size-9 rounded-full border-2 border-subtle peer-checked:ring-3 peer-checked:ring-accent-strong peer-focus-visible:ring-3 peer-focus-visible:ring-accent-strong/50"
                    style={{ background: PROFILE_ACCENTS[accent].color }}
                  />
                  <span className="sr-only">{PROFILE_ACCENTS[accent].label}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="flex flex-col gap-2">
            <span className="text-14 font-medium">Layout</span>
            <Segmented
              label="Layout"
              value={draft.layout}
              options={ProfileLayout.options.map((layout) => ({ value: layout, label: LAYOUT_LABEL[layout] }))}
              onChange={(layout) => patch({ layout })}
              className="self-start"
            />
          </div>
        </Card>
        <Card title="Show">
          <BlocksEditor blocks={draft.blocks} onChange={(blocks) => patch({ blocks })} />
          <label className="flex items-center gap-2 text-14">
            <input
              type="checkbox"
              className="size-4"
              style={CHECK_STYLE}
              checked={draft.indexable}
              onChange={(event) => patch({ indexable: event.target.checked })}
            />
            Let search engines list my public page
          </label>
        </Card>
        <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-3 rounded-xl border bg-layer-1 p-3">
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
      <Card title="Public address">
        <HandleCard key={own.handle ?? ""} own={own} />
        <ShareCard own={own} />
      </Card>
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
  return (
    <div className="flex flex-col gap-3" aria-label="Preview" role="region">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-14 font-semibold">Preview</h2>
        <Segmented label="Preview as" value={audience} options={AUDIENCES} onChange={onAudience} />
      </div>
      <ProfileCard view={shown} showEmpty={audience !== "public"} />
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
      {!failed && !(own.data && view.data) && (
        <div className="h-64 animate-pulse rounded-xl border bg-layer-1" aria-label="Loading" />
      )}
      {failed && <p className="text-14 text-danger-primary">Could not load your profile.</p>}
      {own.data && view.data && <Editor own={own.data} view={view.data} />}
    </section>
  );
}
