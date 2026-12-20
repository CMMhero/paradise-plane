import { Bell, Volume2 } from "lucide-react";
import { useState } from "react";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Label } from "../../components/ui/label";
import { Switch } from "../../components/ui/switch";
import {
  alertBlockEnded,
  askNotificationPermission,
  notificationPermission,
  readAlertPrefs,
  saveAlertPrefs,
  type FocusAlertPrefs,
} from "./alerts";

/** Sound and browser notification for the end of a block; kept on this device. */
export function AlertSettingsCard() {
  const [prefs, setPrefs] = useState<FocusAlertPrefs>(readAlertPrefs);
  const [permission, setPermission] = useState(notificationPermission);

  const update = (next: FocusAlertPrefs) => {
    setPrefs(next);
    saveAlertPrefs(next);
  };
  const toggleNotify = async (on: boolean) => {
    if (!on) return update({ ...prefs, notify: false });
    const answer = permission === "granted" ? "granted" : await askNotificationPermission();
    setPermission(answer);
    update({ ...prefs, notify: answer === "granted" });
  };

  return (
    <Card className="flex flex-col gap-3" aria-label="Alerts">
      <h2 className="text-16 font-semibold">When a block ends</h2>
      <div className="flex items-center justify-between gap-3">
        <Label htmlFor="focus-alert-sound" className="flex items-center gap-2 font-regular">
          <Volume2 className="size-4 text-tertiary" aria-hidden /> Play a sound
        </Label>
        <Switch id="focus-alert-sound" checked={prefs.sound} onCheckedChange={(sound) => update({ ...prefs, sound })} />
      </div>
      <div className="flex items-center justify-between gap-3">
        <Label htmlFor="focus-alert-notify" className="flex items-center gap-2 font-regular">
          <Bell className="size-4 text-tertiary" aria-hidden /> Show a browser notification
        </Label>
        <Switch
          id="focus-alert-notify"
          checked={prefs.notify && permission === "granted"}
          disabled={permission === "unsupported" || permission === "denied"}
          onCheckedChange={(on) => void toggleNotify(on)}
        />
      </div>
      {permission === "denied" && (
        <p className="text-12 text-secondary" role="status">
          Notifications are blocked for this site. Allow them in your browser's site settings.
        </p>
      )}
      {permission === "unsupported" && (
        <p className="text-12 text-secondary" role="status">
          This browser can't show notifications.
        </p>
      )}
      <Button variant="outline" size="sm" className="self-start" onClick={() => alertBlockEnded("focus", prefs)}>
        Try it
      </Button>
    </Card>
  );
}
