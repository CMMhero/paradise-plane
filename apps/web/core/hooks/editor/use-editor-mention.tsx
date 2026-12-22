/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useCallback, useMemo } from "react";
import { useTranslation } from "@plane/i18n";
// plane editor
import type { TMentionSection, TMentionSuggestion } from "@plane/editor";
// plane types
import type { TSearchEntityRequestPayload, TSearchResponse, TUserSearchResponse } from "@plane/types";
// plane ui
import { Avatar } from "@plane/ui";
// helpers
import { getFileURL } from "@plane/utils";
// components
import { PlazaAvatarBorder, PlazaName } from "@/components/plaza/plaza-cosmetics";
// plane web hooks
import { useAdditionalEditorMention } from "@/hooks/use-additional-editor-mention";
import { getRujukanLabel } from "./rujukan-label-cache";
import { useRujukanMention } from "./use-rujukan-mention";

type TArgs = {
  enableAdvancedMentions?: boolean;
  workspaceSlug?: string;
  searchEntity: (payload: TSearchEntityRequestPayload) => Promise<TSearchResponse>;
};

export const useEditorMention = (args: TArgs) => {
  const { enableAdvancedMentions = false, searchEntity, workspaceSlug } = args;
  const { t } = useTranslation();
  const { getEveryoneSection, fetchHashMentions, tip } = useRujukanMention({ workspaceSlug });
  // Teks dropdown yang dirender paket editor (editor tidak punya i18n).
  const mentionLabels = useMemo(() => ({ loading: t("rujukan_ui.loading"), noResults: t("rujukan_ui.none") }), [t]);
  // additional mentions
  const { editorMentionTypes, updateAdditionalSections } = useAdditionalEditorMention({
    enableAdvancedMentions,
  });
  // fetch mentions handler
  const fetchMentions = useCallback(
    async (query: string): Promise<TMentionSection[]> => {
      try {
        const res = await searchEntity({
          count: 5,
          query_type: editorMentionTypes,
          query,
        });
        const suggestionSections: TMentionSection[] = [];
        if (!res) {
          throw new Error("No response found");
        }
        Object.keys(res).map((key) => {
          const responseKey = key as keyof TSearchResponse;
          const response = res[responseKey];
          if (responseKey === "user_mention" && response && response.length > 0) {
            const items: TMentionSuggestion[] = (response as TUserSearchResponse[]).map((user) => ({
              // Paradise: cincin avatar dan gaya nama Plaza orangnya. Daftar 5 orang = satu request gaya.
              icon: (
                <PlazaAvatarBorder userId={user.member__id} size={20}>
                  <Avatar
                    className="flex-shrink-0"
                    src={getFileURL(user.member__avatar_url)}
                    name={user.member__display_name}
                  />
                </PlazaAvatarBorder>
              ),
              titleNode: <PlazaName userId={user.member__id}>{user.member__display_name}</PlazaName>,
              id: user.member__id,
              entity_identifier: user.member__id,
              entity_name: "user_mention",
              // Paradise (2026-11-17): orang di luar departemen BISA disebut dan
              // tampil sebagai nama, tapi server tidak mengirim kabar apa pun
              // kepada mereka (plane/utils/jangkauan_sebutan.py). Ditandai di sini.
              subTitle: user.dikabari === false ? t("rujukan_ui.outside_hint") : undefined,
              title: user.member__display_name,
            }));
            suggestionSections.push({
              key: "users",
              title: t("rujukan_ui.section_people"),
              items,
            });
          }
        });
        const { sections } = updateAdditionalSections({
          response: res,
        });
        return [...getEveryoneSection(query), ...suggestionSections, ...sections];
      } catch (error) {
        console.error("Error in fetching mentions:", error);
        throw error;
      }
    },
    [editorMentionTypes, getEveryoneSection, searchEntity, t, updateAdditionalSections]
  );

  return {
    fetchMentions,
    fetchHashMentions,
    getMentionedEntityLabel: getRujukanLabel,
    tip,
    mentionLabels,
  };
};
