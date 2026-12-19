import { Check, Copy, Download, ExternalLink } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { apiFetch } from "../lib/api-client";
import { Button } from "../components/ui/button";
import { Section } from "../components/ui/card";
import { usePlazaLocation } from "../plaza-context";

/** Starts the Display at once instead of its "Tap Start" screen. */
export const NEW_TAB_QUERY = "?start=manual";

async function downloadExtension(): Promise<boolean> {
  const response = await apiFetch("/standby/newtab-extension.zip").catch(() => null);
  if (!response?.ok) return false;
  const url = URL.createObjectURL(await response.blob());
  const link = Object.assign(document.createElement("a"), { href: url, download: "paradise-display-newtab.zip" });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}

function Steps({ children }: { children: string[] }) {
  return (
    <ol className="list-decimal space-y-0.5 pl-5 text-13 text-secondary">
      {children.map((step) => (
        <li key={step}>{step}</li>
      ))}
    </ol>
  );
}

/**
 * Browsers don't let a site make itself the new tab page, so this offers the two ways that work: a
 * tiny extension for Chromium browsers, and the plain link for a homepage or startup page. It
 * never claims either is set up, because nothing here can tell.
 */
export function NewTabCard() {
  const { href } = usePlazaLocation();
  const link = `${location.origin}${href("/standby")}${NEW_TAB_QUERY}`;
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const copy = () => {
    void navigator.clipboard?.writeText(link).then(
      () => {
        setCopied(true);
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => setCopied(false), 2000);
      },
      () => undefined,
    );
  };

  return (
    <Section title="Use as new tab page">
      <p className="text-13 text-secondary">A website can't set itself as the new tab page, so pick one of these.</p>

      <div className="flex flex-col gap-2">
        <h3 className="text-13 font-medium">Chrome, Edge, Brave, Arc</h3>
        <Steps>
          {[
            "Download the extension and unzip it.",
            "Open chrome://extensions and turn on Developer mode.",
            "Click Load unpacked and choose the unzipped folder.",
          ]}
        </Steps>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              setFailed(false);
              void downloadExtension()
                .then((ok) => setFailed(!ok))
                .finally(() => setBusy(false));
            }}
          >
            <Download /> Download extension
          </Button>
          {failed && <span className="text-12 text-danger-primary">Could not download it. Try again.</span>}
        </div>
        <p className="text-12 text-secondary">
          It opens signed in, because it uses your Space session in this browser.
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <h3 className="text-13 font-medium">Firefox, Safari, or when the browser opens</h3>
        <p className="text-13 text-secondary">
          Set this link as your homepage or startup page. Firefox: Settings, Home, Custom URLs. Safari: Settings,
          General, Homepage. Chrome: Settings, On startup, Open a specific page.
        </p>
        <code className="rounded-lg border bg-layer-2 px-2.5 py-1.5 text-12 break-all select-all">{link}</code>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={copy}>
            {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy link"}
          </Button>
          <Button asChild size="sm" variant="outline">
            <a href={link}>
              <ExternalLink /> Open now
            </a>
          </Button>
        </div>
      </div>
    </Section>
  );
}
