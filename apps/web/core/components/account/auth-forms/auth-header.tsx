/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import useSWR from "swr";
import { useTranslation } from "@plane/i18n";
import type { IWorkspaceMemberInvitation } from "@plane/types";
// components
import { LogoSpinner } from "@/components/common/logo-spinner";
import { WorkspaceLogo } from "@/components/workspace/logo";
// helpers
import { EAuthModes, EAuthSteps } from "@/helpers/authentication.helper";
import { useAplikasiMasuk } from "@/hooks/use-aplikasi-masuk";
// services
import { WorkspaceService } from "@/services/workspace.service";
import { AppLogo } from "@/components/auth-screens/app-showcase";

type TAuthHeader = {
  workspaceSlug: string | undefined;
  invitationId: string | undefined;
  invitationEmail: string | undefined;
  authMode: EAuthModes;
  currentAuthStep: EAuthSteps;
};

// i18n keys per mode; the heading is the same on every step.
const TITLE_KEYS = {
  [EAuthModes.SIGN_IN]: { header: "login_ui.sign_in_title", subHeader: "login_ui.sign_in_subtitle" },
  [EAuthModes.SIGN_UP]: { header: "login_ui.sign_up_title", subHeader: "login_ui.sign_up_subtitle" },
};

const workSpaceService = new WorkspaceService();

export const AuthHeader = observer(function AuthHeader(props: TAuthHeader) {
  const { workspaceSlug, invitationId, invitationEmail, authMode } = props;
  // plane imports
  const { t } = useTranslation();
  const { aplikasi } = useAplikasiMasuk();

  const { data: invitation, isLoading } = useSWR(
    workspaceSlug && invitationId ? `WORKSPACE_INVITATION_${workspaceSlug}_${invitationId}` : null,
    async () => workspaceSlug && invitationId && workSpaceService.getWorkspaceInvitation(workspaceSlug, invitationId),
    {
      revalidateOnFocus: false,
      shouldRetryOnError: false,
    }
  );

  const getHeaderSubHeader = (
    mode: EAuthModes,
    memberInvitation: IWorkspaceMemberInvitation | undefined,
    email: string | undefined
  ) => {
    if (memberInvitation && email && memberInvitation.email === email && memberInvitation.workspace) {
      const workspace = memberInvitation.workspace;
      return {
        header: (
          <span className="relative inline-flex items-center gap-2">
            {t("common.join")}{" "}
            <WorkspaceLogo logo={workspace?.logo_url} name={workspace?.name} classNames="size-9 flex-shrink-0" />{" "}
            {workspace.name}
          </span>
        ),
        subHeader: mode == EAuthModes.SIGN_UP ? t("auth.sign_up.header.label") : t("auth.sign_in.header.label"),
      };
    }

    if (aplikasi && mode === EAuthModes.SIGN_IN) {
      return {
        header: t("login_ui.app_sign_in_title", { name: aplikasi.name }),
        subHeader: t("login_ui.app_sign_in_subtitle", { name: aplikasi.name }),
      };
    }

    return { header: t(TITLE_KEYS[mode].header), subHeader: t(TITLE_KEYS[mode].subHeader) };
  };

  const { header, subHeader } = getHeaderSubHeader(authMode, invitation || undefined, invitationEmail);

  if (isLoading)
    return (
      <div className="flex h-full w-full items-center justify-center">
        <LogoSpinner />
      </div>
    );

  return (
    <AuthHeaderBase
      subHeader={subHeader}
      header={header}
      eyebrow={
        aplikasi ? (
          <span className="inline-flex items-center gap-2">
            <AppLogo aplikasi={aplikasi} className="size-5 text-11" />
            {t("login_ui.app_eyebrow")}
          </span>
        ) : undefined
      }
    />
  );
});

type TAuthHeaderBase = {
  header: React.ReactNode;
  subHeader: string;
  /** Paradise: replaces the "Internal task tracker" label, e.g. for an SSO app. */
  eyebrow?: React.ReactNode;
};

// Paradise: small "Internal task tracker" label, a large heading, then a plain
// line under it (was two equal-weight headings).
export function AuthHeaderBase({ header, subHeader, eyebrow }: TAuthHeaderBase) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col">
      <span className="text-13 font-medium text-accent-primary">{eyebrow ?? t("login_ui.eyebrow")}</span>
      <h1 className="mt-2 text-32 leading-tight font-semibold tracking-tight text-primary">{header}</h1>
      <p className="mt-2 text-14 text-secondary">{subHeader}</p>
    </div>
  );
}
