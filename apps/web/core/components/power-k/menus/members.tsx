/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { Command } from "cmdk";
import { observer } from "mobx-react";
// plane imports
import { Avatar } from "@plane/ui";
import { getFileURL } from "@plane/utils";
// components
import { PlazaAvatarBorder, PlazaName } from "@/components/plaza/plaza-cosmetics";
// hooks
import { useMember } from "@/hooks/store/use-member";
// local imports
import { PowerKModalCommandItem } from "../ui/modal/command-item";

type Props = {
  handleSelect: (assigneeId: string) => void;
  heading?: string;
  userIds: string[] | undefined;
  value: string[];
};

export const PowerKMembersMenu = observer(function PowerKMembersMenu(props: Props) {
  const { handleSelect, heading, userIds, value } = props;
  // store hooks
  const { getUserDetails } = useMember();

  return (
    <Command.Group heading={heading}>
      {userIds?.map((memberId) => {
        const memberDetails = getUserDetails(memberId);
        if (!memberDetails) return;

        return (
          <PowerKModalCommandItem
            key={memberId}
            iconNode={
              <PlazaAvatarBorder userId={memberId} size={20}>
                <Avatar
                  name={memberDetails?.display_name}
                  src={getFileURL(memberDetails?.avatar_url ?? "")}
                  showTooltip={false}
                  className="shrink-0"
                />
              </PlazaAvatarBorder>
            }
            isSelected={value.includes(memberId)}
            label={<PlazaName userId={memberId}>{memberDetails?.display_name}</PlazaName>}
            value={memberDetails?.display_name}
            onSelect={() => handleSelect(memberId)}
          />
        );
      })}
    </Command.Group>
  );
});
