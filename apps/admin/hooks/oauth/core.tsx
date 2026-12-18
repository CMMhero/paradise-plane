/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { Fingerprint, KeyRound, Mails, ScanQrCode, Smartphone } from "lucide-react";
// types
import type {
  TCoreInstanceAuthenticationModeKeys,
  TGetBaseAuthenticationModeProps,
  TInstanceAuthenticationModes,
} from "@plane/types";
// assets
import giteaLogo from "@/app/assets/logos/gitea-logo.svg?url";
import githubLightModeImage from "@/app/assets/logos/github-black.png?url";
import githubDarkModeImage from "@/app/assets/logos/github-white.png?url";
import gitlabLogo from "@/app/assets/logos/gitlab-logo.svg?url";
import googleLogo from "@/app/assets/logos/google-logo.svg?url";
// components
import { EmailCodesConfiguration } from "@/components/authentication/email-config-switch";
import { GiteaConfiguration } from "@/components/authentication/gitea-config";
import { GithubConfiguration } from "@/components/authentication/github-config";
import { GitlabConfiguration } from "@/components/authentication/gitlab-config";
import { GoogleConfiguration } from "@/components/authentication/google-config";
import { PasswordLoginConfiguration } from "@/components/authentication/password-config-switch";
import { MasukConfigSwitch } from "@/components/authentication/masuk-config-switch";
import { godmodeStrings } from "@/app/i18n/godmode";

// Authentication methods
export const getCoreAuthenticationModesMap: (
  props: TGetBaseAuthenticationModeProps
) => Record<TCoreInstanceAuthenticationModeKeys, TInstanceAuthenticationModes> = ({
  disabled,
  updateConfig,
  resolvedTheme,
}) => ({
  "unique-codes": {
    key: "unique-codes",
    name: "Unique codes",
    description: "Sign in or sign up with a code sent by email. Needs SMTP to be set up.",
    icon: <Mails className="h-6 w-6 p-0.5 text-tertiary" />,
    config: <EmailCodesConfiguration disabled={disabled} updateConfig={updateConfig} />,
    enabledConfigKey: "ENABLE_MAGIC_LINK_LOGIN",
  },
  "passwords-login": {
    key: "passwords-login",
    name: "Passwords",
    description: "Allow members to create accounts with passwords and use it with their email addresses to sign in.",
    icon: <KeyRound className="h-6 w-6 p-0.5 text-tertiary" />,
    config: <PasswordLoginConfiguration disabled={disabled} updateConfig={updateConfig} />,
    enabledConfigKey: "ENABLE_EMAIL_PASSWORD",
  },
  // Paradise: masuk tanpa kata sandi (paradise/MASUK.md). Setiap orang memasangnya sendiri.
  passkeys: {
    key: "passkeys",
    name: godmodeStrings.masuk.passkeys_name,
    description: godmodeStrings.masuk.passkeys_description,
    icon: <Fingerprint className="h-6 w-6 p-0.5 text-tertiary" />,
    config: (
      <MasukConfigSwitch
        configKey="ENABLE_PASSKEY_LOGIN"
        label={godmodeStrings.masuk.passkeys_name}
        disabled={disabled}
        updateConfig={updateConfig}
      />
    ),
    enabledConfigKey: "ENABLE_PASSKEY_LOGIN",
  },
  "authenticator-app": {
    key: "authenticator-app",
    name: godmodeStrings.masuk.authenticator_name,
    description: godmodeStrings.masuk.authenticator_description,
    icon: <Smartphone className="h-6 w-6 p-0.5 text-tertiary" />,
    config: (
      <MasukConfigSwitch
        configKey="ENABLE_TOTP_LOGIN"
        label={godmodeStrings.masuk.authenticator_name}
        disabled={disabled}
        updateConfig={updateConfig}
      />
    ),
    enabledConfigKey: "ENABLE_TOTP_LOGIN",
  },
  "qr-sign-in": {
    key: "qr-sign-in",
    name: godmodeStrings.masuk.qr_name,
    description: godmodeStrings.masuk.qr_description,
    icon: <ScanQrCode className="h-6 w-6 p-0.5 text-tertiary" />,
    config: (
      <MasukConfigSwitch
        configKey="ENABLE_QR_LOGIN"
        label={godmodeStrings.masuk.qr_name}
        disabled={disabled}
        updateConfig={updateConfig}
      />
    ),
    enabledConfigKey: "ENABLE_QR_LOGIN",
  },
  google: {
    key: "google",
    name: "Google",
    description: "Allow members to sign in or sign up with their Google accounts.",
    icon: <img src={googleLogo} height={20} width={20} alt="Google Logo" />,
    config: <GoogleConfiguration disabled={disabled} updateConfig={updateConfig} />,
    enabledConfigKey: "IS_GOOGLE_ENABLED",
  },
  github: {
    key: "github",
    name: "GitHub",
    description: "Allow members to sign in or sign up with their GitHub accounts.",
    icon: (
      <img
        src={resolvedTheme === "dark" ? githubDarkModeImage : githubLightModeImage}
        height={20}
        width={20}
        alt="GitHub Logo"
      />
    ),
    config: <GithubConfiguration disabled={disabled} updateConfig={updateConfig} />,
    enabledConfigKey: "IS_GITHUB_ENABLED",
  },
  gitlab: {
    key: "gitlab",
    name: "GitLab",
    description: "Allow members to sign in or sign up with their GitLab accounts.",
    icon: <img src={gitlabLogo} height={20} width={20} alt="GitLab Logo" />,
    config: <GitlabConfiguration disabled={disabled} updateConfig={updateConfig} />,
    enabledConfigKey: "IS_GITLAB_ENABLED",
  },
  gitea: {
    key: "gitea",
    name: "Gitea",
    description: "Allow members to sign in or sign up with their Gitea accounts.",
    icon: <img src={giteaLogo} height={20} width={20} alt="Gitea Logo" />,
    config: <GiteaConfiguration disabled={disabled} updateConfig={updateConfig} />,
    enabledConfigKey: "IS_GITEA_ENABLED",
  },
});
