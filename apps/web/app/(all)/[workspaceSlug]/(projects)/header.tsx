/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import { LayoutGrid } from "lucide-react";
// plane imports
import { useTranslation } from "@plane/i18n";
import { Button } from "@plane/propel/button";
import { HomeIcon } from "@plane/propel/icons";
import { Breadcrumbs, Header } from "@plane/ui";
// components
import { BreadcrumbLink } from "@/components/common/breadcrumb-link";
// hooks
import { useHome } from "@/hooks/store/use-home";
import { usePlazaAvailability } from "@/hooks/use-plaza";

export const WorkspaceDashboardHeader = observer(function WorkspaceDashboardHeader() {
  // plane hooks
  const { t } = useTranslation();
  // hooks
  const { toggleWidgetSettings, showWidgetSettings } = useHome();
  const { availability } = usePlazaAvailability();
  // On the one-board home the board has its own Done and Cancel while customizing; the old list's
  // dialog (no Plaza) keeps the button behind it.
  const customizingBoard = availability === "available" && showWidgetSettings;

  return (
    <>
      <Header>
        <Header.LeftItem>
          <div className="flex items-center gap-2">
            <Breadcrumbs>
              <Breadcrumbs.Item
                component={
                  <BreadcrumbLink label={t("home.title")} icon={<HomeIcon className="h-4 w-4 text-tertiary" />} />
                }
              />
            </Breadcrumbs>
          </div>
        </Header.LeftItem>
        <Header.RightItem>
          {!customizingBoard && (
            <Button
              variant="secondary"
              size="lg"
              onClick={() => toggleWidgetSettings(true)}
              // teksnya disembunyikan di layar sempit; nama tetap ada lewat aria-label (sama dengan teks terlihat)
              aria-label={t("home.customize")}
              className="my-auto mb-0"
              prependIcon={<LayoutGrid />}
            >
              <div className="hidden sm:hidden md:block">{t("home.customize")}</div>
            </Button>
          )}
        </Header.RightItem>
      </Header>
    </>
  );
});
