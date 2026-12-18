import { Copy } from "lucide-react";
import { useState } from "react";
import { Button } from "../../components/ui/button";
import { fetchOrderText } from "./api";

/**
 * Copies the server's WhatsApp message. When the clipboard API refuses (an insecure page, a locked-down
 * webview), the text shows in a box to copy by hand.
 */
export function ShareText({ orderId }: { orderId: string }) {
  const [status, setStatus] = useState("");
  const [fallback, setFallback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function copy() {
    setBusy(true);
    setFallback(null);
    setStatus("");
    try {
      const { text } = await fetchOrderText(orderId);
      try {
        await navigator.clipboard.writeText(text);
        setStatus("Copied. Paste it into WhatsApp.");
      } catch {
        setFallback(text);
        setStatus("Could not copy automatically. Select the text below and copy it.");
      }
    } catch {
      setStatus("The message did not load. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div>
        <Button variant="outline" onClick={() => void copy()} disabled={busy}>
          <Copy aria-hidden />
          Copy as text for WhatsApp
        </Button>
      </div>
      <p className="min-h-5 text-14 text-secondary" role="status" aria-live="polite">
        {status}
      </p>
      {fallback !== null && (
        <>
          <label htmlFor={`share-${orderId}`} className="sr-only">
            WhatsApp message
          </label>
          <textarea
            id={`share-${orderId}`}
            readOnly
            rows={10}
            value={fallback}
            onFocus={(event) => event.currentTarget.select()}
            className="w-full rounded-lg border bg-surface-1 p-3 text-14 outline-none focus-visible:ring-3 focus-visible:ring-accent-strong/50"
          />
        </>
      )}
    </div>
  );
}
