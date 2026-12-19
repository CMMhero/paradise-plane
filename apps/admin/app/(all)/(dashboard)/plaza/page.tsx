/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Integrations > Paradise Plaza
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import useSWR from "swr";
import { Loader } from "@plane/ui";
// components
import { PageWrapper } from "@/components/common/page-wrapper";
import { Section } from "@/components/common/paradise";
import { MenuTabs } from "@/components/common/section-tabs";
// hooks
import { godmodeStrings, useGodmodeStrings } from "@/app/i18n/godmode";
import { useInstance } from "@/hooks/store";
// types
import type { Route } from "./+types/page";
// local
import { PlazaForm } from "./form";
import { KataPipaAnswers } from "./kata-pipa-answers";

const PlazaPage = observer(function PlazaPage(_props: Route.ComponentProps) {
  const { s } = useGodmodeStrings();
  const t = s.settings;
  const { formattedConfig, fetchInstanceConfigurations } = useInstance();

  useSWR("INSTANCE_CONFIGURATIONS", () => fetchInstanceConfigurations());

  return (
    <PageWrapper header={t.tabs.integrations_plaza}>
      <MenuTabs menu="integrations" />
      {formattedConfig ? (
        <div className="space-y-10">
          <Section title={t.plaza.card_title} description={t.plaza.card_help}>
            <PlazaForm config={formattedConfig} />
          </Section>
          <Section title={t.plaza.answers.title} description={t.plaza.answers.help}>
            <KataPipaAnswers enabled={formattedConfig.PLAZA_ENABLED === "1"} />
          </Section>
        </div>
      ) : (
        <Loader className="space-y-8">
          <Loader.Item height="50px" width="50%" />
          <Loader.Item height="50px" width="20%" />
        </Loader>
      )}
    </PageWrapper>
  );
});

export const meta: Route.MetaFunction = () => [
  { title: `${godmodeStrings.settings.tabs.integrations_plaza.title} - God Mode` },
];

export default PlazaPage;
