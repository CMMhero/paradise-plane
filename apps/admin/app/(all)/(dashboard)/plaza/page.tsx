/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Integrations > Paradise Plaza
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useCallback, useState } from "react";
import { observer } from "mobx-react";
import useSWR from "swr";
import { Loader } from "@plane/ui";
// components
import { PageWrapper } from "@/components/common/page-wrapper";
import { Section } from "@/components/common/paradise";
import { MenuTabs } from "@/components/common/section-tabs";
import { PLAZA_SECTION_TEXT, plazaAnchor } from "@/components/settings/plaza-settings";
// hooks
import { godmodeStrings, useGodmodeStrings } from "@/app/i18n/godmode";
import { useInstance } from "@/hooks/store";
// types
import type { Route } from "./+types/page";
// local
import { CollectionStudio } from "./collection-studio";
import { PlazaForm } from "./form";
import { DailyPackSettings } from "./daily-pack-settings";
import { GiftPacks, type GiftPick } from "./gift-packs";
import { KataPipaAnswers } from "./kata-pipa-answers";
import { PackSimulation } from "./pack-simulation";
import { PlazaCatalog } from "./plaza-catalog";

const PlazaPage = observer(function PlazaPage(_props: Route.ComponentProps) {
  const { s } = useGodmodeStrings();
  const t = s.settings;
  const { formattedConfig, fetchInstanceConfigurations } = useInstance();

  const [picked, setPicked] = useState<GiftPick | null>(null);
  // "Send this pack" in the studio fills in the gift form and goes there; sending stays a step of its own.
  const giveAway = useCallback((pack: Pick<GiftPick, "kind" | "category">) => {
    setPicked({ kind: pack.kind, category: pack.category, at: Date.now() });
    document.getElementById(plazaAnchor("gifts"))?.scrollIntoView({ block: "start" });
  }, []);

  useSWR("INSTANCE_CONFIGURATIONS", () => fetchInstanceConfigurations());

  return (
    <PageWrapper header={t.tabs.integrations_plaza}>
      <MenuTabs menu="integrations" />
      {formattedConfig ? (
        <div className="space-y-10">
          <Section id={plazaAnchor("card")} title={t.plaza.card_title} description={t.plaza.card_help}>
            <PlazaForm config={formattedConfig} />
          </Section>
          <Section id={plazaAnchor("answers")} title={t.plaza.answers.title} description={t.plaza.answers.help}>
            <KataPipaAnswers enabled={formattedConfig.PLAZA_ENABLED === "1"} />
          </Section>
          <Section
            id={plazaAnchor("daily")}
            title={PLAZA_SECTION_TEXT.daily.title}
            description={PLAZA_SECTION_TEXT.daily.help}
          >
            <DailyPackSettings enabled={formattedConfig.PLAZA_ENABLED === "1"} />
          </Section>
          <Section
            id={plazaAnchor("collection")}
            title={PLAZA_SECTION_TEXT.collection.title}
            description={PLAZA_SECTION_TEXT.collection.help}
          >
            <CollectionStudio enabled={formattedConfig.PLAZA_ENABLED === "1"} onSend={giveAway} />
          </Section>
          <Section
            id={plazaAnchor("gifts")}
            title={PLAZA_SECTION_TEXT.gifts.title}
            description={PLAZA_SECTION_TEXT.gifts.help}
          >
            <GiftPacks enabled={formattedConfig.PLAZA_ENABLED === "1"} picked={picked} />
          </Section>
          <Section
            id={plazaAnchor("simulation")}
            title={PLAZA_SECTION_TEXT.simulation.title}
            description={PLAZA_SECTION_TEXT.simulation.help}
          >
            <PackSimulation />
          </Section>
          <Section
            id={plazaAnchor("catalog")}
            title={PLAZA_SECTION_TEXT.catalog.title}
            description={PLAZA_SECTION_TEXT.catalog.help}
          >
            <PlazaCatalog enabled={formattedConfig.PLAZA_ENABLED === "1"} />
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
