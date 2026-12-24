import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ChevronRight, Download, Eye, File, Folder, HardDrive, RefreshCw } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "../../../components/ui/button";
import { Input } from "../../../components/ui/input";
import { Label } from "../../../components/ui/label";
import { Skeleton } from "../../../components/ui/skeleton";
import { nasErrorCode, type HostLobbyTools, type HostNas, type HostNasEntry } from "../../../host-lobby-tools";
import { safeHref } from "../../../lib/safe-href";
import { HostLink } from "./board-panels";
import { nasCrumbs, nasDate, nasFilter, nasParent, nasPreview, nasSize } from "./nas-format";

/**
 * The company's file share in the lobby: walk its folders, filter a folder by name, preview small
 * images, PDFs and text files, and download anything. The host reads the share in the person's
 * browser through an internal app they may use (`HostNas`); Plaza's server never sees a file.
 * A host with its own browser (`NasBrowser`) shows that instead.
 */
export function NasPanel({ tools }: { tools: HostLobbyTools }) {
  if (tools.NasBrowser) return <tools.NasBrowser />;
  if (!tools.nas) return <p className="text-13 text-secondary">The file share is not available here.</p>;
  return <NasBrowser nas={tools.nas} account={tools.account} />;
}

function Problem({ nas, error, onRetry }: { nas: HostNas; error: unknown; onRetry: () => void }) {
  const code = nasErrorCode(error);
  const words = {
    signin: `Sign in to ${nas.name} first, then try again.`,
    denied: `You don't have access to the file share in ${nas.name}.`,
    unreachable: `The file share can't be read from here right now.`,
    failed: error instanceof Error && error.message ? error.message : "The file share did not answer.",
  }[code];
  return (
    <div className="flex flex-col items-start gap-2 rounded-lg bg-layer-1 p-3 text-13" role="alert">
      <p>{words}</p>
      <div className="flex flex-wrap items-center gap-3">
        {code === "signin" && nas.signInUrl && <HostLink href={nas.signInUrl}>Sign in to {nas.name}</HostLink>}
        {code !== "denied" && (
          <Button variant="outline" size="sm" onClick={onRetry}>
            <RefreshCw aria-hidden /> Try again
          </Button>
        )}
        {code !== "denied" && nas.appUrl && <HostLink href={nas.appUrl}>Open in {nas.name}</HostLink>}
      </div>
    </div>
  );
}

/** An image or PDF from bytes: the object URL is set on the element directly and revoked when it goes. */
function BlobMedia({ blob, kind, name }: { blob: Blob; kind: "image" | "pdf"; name: string }) {
  const image = useRef<HTMLImageElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const element = kind === "image" ? image.current : frame.current;
    if (!element) return;
    const url = URL.createObjectURL(blob);
    element.src = url;
    return () => URL.revokeObjectURL(url);
  }, [blob, kind]);
  return kind === "image" ? (
    <img ref={image} alt={name} className="max-h-[60vh] w-auto max-w-full self-center rounded-lg object-contain" />
  ) : (
    <iframe ref={frame} aria-label={name} className="h-[60vh] w-full rounded-lg bg-white" />
  );
}

/** One file's preview: text, or an image or PDF, with the lobby's own type. */
function Preview({ nas, entry, onBack }: { nas: HostNas; entry: HostNasEntry; onBack: () => void }) {
  const kind = nasPreview(entry);
  const file = useQuery({
    queryKey: ["lobby-tools", "nas-file", entry.path, entry.modifiedAt],
    queryFn: async () => {
      const blob = await nas.read!(entry);
      // The type is ours, from the extension: an HTML file named `.txt` is shown as text.
      return kind!.kind === "text" ? { text: await blob.text() } : { blob: new Blob([blob], { type: kind!.type }) };
    },
    enabled: !!kind && !!nas.read,
    staleTime: 60_000,
    gcTime: 60_000,
  });
  const download = safeHref(nas.downloadUrl(entry));

  return (
    <article className="flex flex-col gap-3" aria-label={entry.name}>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="ghost" size="sm" onClick={onBack}>
          <ArrowLeft aria-hidden /> Back
        </Button>
        <h4 className="min-w-0 flex-1 truncate text-14 font-semibold">{entry.name}</h4>
        {download && (
          <Button variant="outline" size="sm" asChild>
            <a href={download} target="_blank" rel="noopener noreferrer">
              <Download aria-hidden /> Download
            </a>
          </Button>
        )}
      </div>
      <p className="text-12 text-tertiary">
        {[nasSize(entry.size), nasDate(entry.modifiedAt)].filter(Boolean).join(" · ")}
      </p>
      {file.isPending ? (
        <Skeleton className="h-64" />
      ) : file.isError ? (
        <p className="text-13 text-secondary" role="alert">
          The preview did not load. The download still works.
        </p>
      ) : file.data && "text" in file.data ? (
        <pre className="max-h-[60vh] overflow-auto rounded-lg bg-layer-1 p-3 text-12 whitespace-pre-wrap break-words">
          {file.data.text}
        </pre>
      ) : file.data && "blob" in file.data ? (
        <BlobMedia blob={file.data.blob} kind={kind?.kind === "pdf" ? "pdf" : "image"} name={entry.name} />
      ) : null}
    </article>
  );
}

function NasRow({
  entry,
  nas,
  onOpen,
  onPreview,
}: {
  entry: HostNasEntry;
  nas: HostNas;
  onOpen: (path: string) => void;
  onPreview: (entry: HostNasEntry) => void;
}) {
  const canPreview = !!nas.read && nasPreview(entry) !== null;
  const download = entry.dir ? undefined : safeHref(nas.downloadUrl(entry));
  const meta = [nasSize(entry.size), nasDate(entry.modifiedAt)].filter(Boolean).join(" · ");
  const body = (
    <>
      {entry.dir ? (
        <Folder className="size-4 shrink-0 text-secondary" aria-hidden />
      ) : (
        <File className="size-4 shrink-0 text-tertiary" aria-hidden />
      )}
      <span className="min-w-0 flex-1 truncate text-left text-14">{entry.name}</span>
      {meta && (
        <span className="hidden shrink-0 text-12 font-regular text-tertiary tabular-nums @md:inline">{meta}</span>
      )}
    </>
  );
  const rowClass = "h-auto min-h-10 w-full justify-start gap-2 rounded-lg px-3 py-2";
  return (
    <li className="flex min-w-0 items-center gap-1">
      {entry.dir || canPreview ? (
        <Button
          variant="ghost"
          className={`${rowClass} min-w-0 flex-1`}
          aria-label={entry.dir ? `Open folder ${entry.name}` : `Preview ${entry.name}`}
          onClick={() => (entry.dir ? onOpen(entry.path) : onPreview(entry))}
        >
          {body}
          {!entry.dir && <Eye className="size-3.5 shrink-0 text-tertiary" aria-hidden />}
        </Button>
      ) : (
        <div className={`flex items-center ${rowClass} min-w-0 flex-1`}>{body}</div>
      )}
      {download && (
        <Button variant="ghost" size="icon" className="shrink-0" asChild>
          <a href={download} target="_blank" rel="noopener noreferrer" aria-label={`Download ${entry.name}`}>
            <Download aria-hidden />
          </a>
        </Button>
      )}
    </li>
  );
}

export function NasBrowser({ nas, account }: { nas: HostNas; account: string }) {
  const id = useId();
  // null: the share's start folder, as the host decides; then the folder the person walked to.
  const [path, setPath] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [preview, setPreview] = useState<HostNasEntry | null>(null);
  const folder = useQuery({
    queryKey: ["lobby-tools", account, "nas", path],
    queryFn: () => nas.list(path),
    staleTime: 30_000,
    retry: (count, error) => nasErrorCode(error) === "failed" && count < 1,
  });
  const open = (next: string) => {
    setPath(next);
    setQuery("");
    setPreview(null);
  };

  if (preview) return <Preview nas={nas} entry={preview} onBack={() => setPreview(null)} />;

  const here = folder.data?.path ?? path ?? "";
  const parent = nasParent(here);
  const shown = folder.data ? nasFilter(folder.data.entries, query) : [];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex min-w-0 items-center gap-1">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Up one folder"
          disabled={parent === null}
          onClick={() => parent !== null && open(parent)}
        >
          <ArrowLeft aria-hidden />
        </Button>
        <nav aria-label="Where you are on the share" className="flex min-w-0 flex-wrap items-center gap-0.5 text-13">
          <Button variant="link" size="sm" className="px-1 pointer-coarse:min-h-11" onClick={() => open("")}>
            <HardDrive aria-hidden /> Share
          </Button>
          {nasCrumbs(here).map((step, index, all) => (
            <span key={step.path} className="flex min-w-0 items-center gap-0.5">
              <ChevronRight className="size-3.5 shrink-0 text-tertiary" aria-hidden />
              {index === all.length - 1 ? (
                <span className="max-w-48 truncate px-1 font-medium" aria-current="page">
                  {step.name}
                </span>
              ) : (
                <Button
                  variant="link"
                  size="sm"
                  className="max-w-40 truncate px-1 pointer-coarse:min-h-11"
                  onClick={() => open(step.path)}
                >
                  {step.name}
                </Button>
              )}
            </span>
          ))}
        </nav>
      </div>
      <Label className="sr-only" htmlFor={`${id}-q`}>
        Find in this folder
      </Label>
      <Input
        id={`${id}-q`}
        type="search"
        placeholder="Find in this folder"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      {folder.isPending ? (
        <Skeleton className="h-48" />
      ) : folder.isError ? (
        <Problem nas={nas} error={folder.error} onRetry={() => void folder.refetch()} />
      ) : shown.length === 0 ? (
        <p className="text-13 text-secondary">{query ? "Nothing here matches." : "This folder is empty."}</p>
      ) : (
        <ul className="flex flex-col gap-0.5" aria-label="Files and folders">
          {shown.map((entry) => (
            <NasRow key={entry.path} entry={entry} nas={nas} onOpen={open} onPreview={setPreview} />
          ))}
        </ul>
      )}
      {nas.appUrl && <HostLink href={nas.appUrl}>Open in {nas.name}</HostLink>}
    </div>
  );
}
