/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Plaza di dalam Space
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import { useParams, usePathname } from "next/navigation";
// plane imports
import { plazaNav } from "@plaza/ui/nav";
import { useTranslation } from "@plane/i18n";
import { Breadcrumbs, Header } from "@plane/ui";
// components
import { BreadcrumbLink } from "@/components/common/breadcrumb-link";
import { plazaLabel } from "@/components/plaza/plaza-label";
import { PlazaIcon, PlazaNavIcon } from "@/components/plaza/plaza-nav-icon";
import { isPlazaItemActive } from "@/components/workspace/sidebar/plaza-menu";

export const PlazaHeader = observer(function PlazaHeader() {
  const { t } = useTranslation();
  const pathname = usePathname();
  const { workspaceSlug } = useParams();
  const base = `/${workspaceSlug?.toString() ?? ""}/plaza`;
  // Home ("/") tidak diberi remah kedua: "Plaza" saja sudah menamainya.
  const section = plazaNav.find((item) => item.path !== "/" && isPlazaItemActive(pathname, base, item.path));

  return (
    <Header>
      <Header.LeftItem>
        <Breadcrumbs>
          <Breadcrumbs.Item
            component={<BreadcrumbLink label={t("plaza.title")} href={`${base}/`} icon={<PlazaIcon />} />}
          />
          {section && (
            <Breadcrumbs.Item
              component={
                <BreadcrumbLink
                  label={plazaLabel(t, section)}
                  href={`${base}${section.path}`}
                  icon={<PlazaNavIcon name={section.icon} />}
                />
              }
            />
          )}
        </Breadcrumbs>
      </Header.LeftItem>
    </Header>
  );
});
