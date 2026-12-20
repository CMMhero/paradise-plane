/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: wizard sambutan (onboarding)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { BookOpen, Building2, CircleCheck, MessagesSquare } from "lucide-react";
import { observer } from "mobx-react";
// plane imports
import { useTranslation } from "@plane/i18n";
import { Button } from "@plane/propel/button";
// hooks
import { useUser } from "@/hooks/store/user";

type Props = {
  workspaceSlug: string;
  /** Dibuka ulang dari Settings: teks sedikit berbeda. */
  replay: boolean;
  busy: boolean;
  /** Selesaikan wizard lalu buka halaman ini. */
  onOpen: (path: string) => void;
};

export const DoneStep = observer(function DoneStep({ workspaceSlug, replay, busy, onOpen }: Props) {
  const { t } = useTranslation();
  const { data: user } = useUser();
  const links = [
    { key: "chat", icon: MessagesSquare, path: `/${workspaceSlug}/chat` },
    { key: "wiki", icon: BookOpen, path: `/${workspaceSlug}/wiki` },
    { key: "departments", icon: Building2, path: `/${workspaceSlug}/projects` },
  ] as const;

  return (
    <div className="flex flex-col items-center gap-4 py-6 text-center">
      <span className="grid size-16 place-items-center rounded-full bg-success-subtle text-success-primary">
        <CircleCheck className="size-8" aria-hidden />
      </span>
      <h3 className="text-h4-semibold text-primary">
        {t("setup_wizard_ui.done.title", { name: user?.display_name || user?.first_name || "" })}
      </h3>
      <p className="max-w-md text-body-sm-regular text-secondary">
        {t(replay ? "setup_wizard_ui.done.body_replay" : "setup_wizard_ui.done.body")}
      </p>
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        {links.map(({ key, icon: Icon, path }) => (
          <Button
            key={key}
            variant="secondary"
            size="lg"
            prependIcon={<Icon />}
            disabled={busy}
            onClick={() => onOpen(path)}
          >
            {t(`setup_wizard_ui.done.open_${key}`)}
          </Button>
        ))}
      </div>
      <p className="text-body-xs-regular text-tertiary">{t("setup_wizard_ui.done.again_hint")}</p>
    </div>
  );
});
