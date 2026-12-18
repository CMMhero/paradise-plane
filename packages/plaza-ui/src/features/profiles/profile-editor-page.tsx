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
} from "@plaza/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowLeft, ArrowUp, Check, Copy, Download, Plus, Trash2 } from "lucide-react";
import { useEffect, useId, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { Button } from "../../components/ui/button";
import { cn } from "../../lib/utils";
import { usePlazaLocation } from "../../plaza-context";
import { fieldClass } from "../common/work-item-select";
import { ApiError } from "../common/http";
import { PublicBadge } from "./profile-card";
import {
  fetchOwnProfile,
  OWN_PROFILE_KEY,
  profileErrorText,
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

function Card({ title, description, children }: { title: string; description?: ReactNode; children: ReactNode }) {
  const id = useId();
  return (
    <section className="flex flex-col gap-4 rounded-xl border bg-layer-1 p-5" aria-labelledby={id}>
      <div className="flex flex-col gap-1">
        <h2 id={id} className="text-16 font-semibold">
          {title}
        </h2>
        {description && <p className="text-14 text-secondary">{description}</p>}
      </div>
      {children}
    </section>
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
    onSuccess: (data) => client.setQueryData(OWN_PROFILE_KEY, data),
  });
  const unchanged = wanted === (own.handle ?? "");
  const locked = own.handle_change_at !== null;
  return (
    <Card
      title="Handle"
      description="Your short name for the public address. Pick freely, then change it at most once a week. An old handle forwards to the new one for 30 days."
    >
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
        <div className="flex flex-wrap items-center gap-2">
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
            className={cn(fieldClass, "max-w-xs flex-1")}
          />
          <Button type="submit" disabled={locked || unchanged || !wanted || problem !== null || save.isPending}>
            {own.handle ? "Change" : "Save"}
          </Button>
        </div>
        <p id={`${id}-hint`} className={cn("text-12", problem ? "text-danger-primary" : "text-secondary")}>
          {problem
            ? HANDLE_PROBLEM_TEXT[problem]
            : locked
              ? `You can change it again after ${WHEN.format(new Date(own.handle_change_at!))}.`
              : "3 to 30 characters: lowercase letters, digits, dots, underscores and dashes."}
        </p>
        {save.isError && (
          <p className="text-14 text-danger-primary" role="alert">
            {errorText(save.error)}
          </p>
        )}
      </form>
    </Card>
  );
}

function ShareCard({ own }: { own: OwnProfile }) {
  const client = useQueryClient();
  const [copied, setCopied] = useState(false);
  const toggle = useMutation({
    mutationFn: () => (own.is_public ? unpublishProfile() : publishProfile()),
    onSuccess: (data) => client.setQueryData(OWN_PROFILE_KEY, data),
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
    <Card
      title="Public page"
      description="Your page is visible to colleagues inside Space. Make it public to share it with anyone, like a link-in-bio page. Only the blocks you switch on below show there."
    >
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
          <QrCode text={url} label={`QR code for ${url}`} className="size-32 rounded-lg border" />
          <div className="flex min-w-0 flex-col gap-2">
            <code className="rounded-md bg-layer-2 px-2 py-1 text-14 break-all">{url}</code>
            <p className="text-12 text-secondary">
              {own.is_public
                ? "Anyone with the link or the QR code can open it."
                : "The address and QR code work once the page is public."}
            </p>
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
                <Download aria-hidden /> QR code (SVG)
              </Button>
            </div>
          </div>
        </div>
      )}
    </Card>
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
      {links.length === 0 && <p className="text-14 text-secondary">No links yet.</p>}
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
      <legend className="mb-1 text-14 font-medium">Blocks</legend>
      <p className="text-12 text-secondary">
        Colleagues see every block in this order. Tick the ones that also show on the public page.
      </p>
      <ol className="flex flex-col gap-1">
        {blocks.map((block, index) => (
          <li key={block.key} className="flex items-center gap-2 rounded-lg border bg-surface-1 px-3 py-1.5">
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
              <span className="text-12 text-secondary">{block.on ? "public" : "colleagues only"}</span>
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

function PageCard({ own }: { own: OwnProfile }) {
  const id = useId();
  const client = useQueryClient();
  const [draft, setDraft] = useState<ProfileSettings>(() => pickSettings(own));
  const [saved, setSaved] = useState(false);
  useEffect(() => setSaved(false), [draft]);
  const parsed = ProfileSettings.safeParse(draft);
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
    <Card title="Your page" description="What colleagues see, and what the public page shows.">
      <form
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          if (parsed.success) save.mutate();
        }}
      >
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-headline`} className="text-14 font-medium">
            Headline
          </label>
          <input
            id={`${id}-headline`}
            value={draft.headline}
            maxLength={HEADLINE_MAX}
            placeholder="Logistics Supervisor at PT Paradise Perkasa"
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
                  className="block size-8 rounded-full border-2 border-subtle peer-checked:ring-3 peer-checked:ring-accent-strong peer-focus-visible:ring-3 peer-focus-visible:ring-accent-strong/50"
                  style={{ background: PROFILE_ACCENTS[accent].color }}
                />
                <span className="sr-only">{PROFILE_ACCENTS[accent].label}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-14 font-medium">Public page layout</legend>
          <div className="flex flex-wrap gap-2">
            {ProfileLayout.options.map((layout) => (
              <label
                key={layout}
                className="flex cursor-pointer items-center gap-2 rounded-lg border bg-surface-1 px-3 py-1.5 text-14 has-checked:border-accent-strong has-checked:bg-accent-primary/10"
              >
                <input
                  type="radio"
                  name={`${id}-layout`}
                  value={layout}
                  checked={draft.layout === layout}
                  onChange={() => patch({ layout })}
                  style={CHECK_STYLE}
                />
                {LAYOUT_LABEL[layout]}
              </label>
            ))}
          </div>
        </fieldset>
        <BlocksEditor blocks={draft.blocks} onChange={(blocks) => patch({ blocks })} />
        <label className="flex items-start gap-2 text-14">
          <input
            type="checkbox"
            className="mt-0.5 size-4"
            style={CHECK_STYLE}
            checked={draft.indexable}
            onChange={(event) => patch({ indexable: event.target.checked })}
          />
          <span>
            Let search engines list my public page
            <span className="block text-12 text-secondary">Off by default, so a name search doesn't find it.</span>
          </span>
        </label>
        <p className="text-14 text-secondary">
          Pinned badges (up to 3, shown in your Space profile popup) are chosen on your profile, next to each badge.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={!parsed.success || save.isPending}>
            Save page
          </Button>
          {!parsed.success && (
            <span className="text-14 text-danger-primary">
              {parsed.error.issues[0]?.message ?? "Check the fields."}
            </span>
          )}
          {saved && (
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
    </Card>
  );
}

const pickSettings = (own: OwnProfile): ProfileSettings => ({
  headline: own.headline,
  bio: own.bio,
  links: own.links,
  accent: own.accent,
  layout: own.layout,
  blocks: own.blocks,
  indexable: own.indexable,
});

/** `/profile/edit`: handle, publishing with QR code, and the page itself. */
export function ProfileEditorPage() {
  const { href } = usePlazaLocation();
  const own = useQuery({ queryKey: OWN_PROFILE_KEY, queryFn: fetchOwnProfile });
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
      {own.isPending && <div className="h-64 animate-pulse rounded-xl border bg-layer-1" aria-label="Loading" />}
      {own.isError && <p className="text-14 text-danger-primary">Could not load your profile.</p>}
      {own.data && (
        <>
          <HandleCard key={own.data.handle ?? ""} own={own.data} />
          <ShareCard own={own.data} />
          <PageCard own={own.data} />
        </>
      )}
    </section>
  );
}
