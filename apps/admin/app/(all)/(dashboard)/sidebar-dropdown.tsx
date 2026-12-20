/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { Fragment, useEffect, useState } from "react";
import { observer } from "mobx-react";
import { useTheme as useNextTheme } from "next-themes";
import { Check, LogOut, UserCog2 } from "lucide-react";
import { Menu, Transition } from "@headlessui/react";
// plane internal packages
import { API_BASE_URL, THEME_OPTIONS } from "@plane/constants";
import { AuthService } from "@plane/services";
import { Avatar } from "@plane/ui";
import { getFileURL, cn } from "@plane/utils";
// hooks
import { useTheme, useUser } from "@/hooks/store";
import { useGodmodeStrings } from "@/app/i18n/godmode";
import { useProfileTheme } from "@/hooks/use-profile-theme";
import { setToast, TOAST_TYPE } from "@plane/propel/toast";

// service initialization
const authService = new AuthService();

export const AdminSidebarDropdown = observer(function AdminSidebarDropdown() {
  // store hooks
  const { isSidebarCollapsed } = useTheme();
  const { currentUser, signOut } = useUser();
  // hooks
  const { theme: activeTheme, setTheme } = useNextTheme();
  const { theme: profileTheme, save: saveProfileTheme } = useProfileTheme();
  const { s: strings } = useGodmodeStrings();
  // state
  const [csrfToken, setCsrfToken] = useState<string | undefined>(undefined);
  // Paradise: the Space theme list. "Custom" only shows when Space already has a palette for it.
  const hasPalette = !!(profileTheme?.primary && profileTheme?.background);
  const themeOptions = THEME_OPTIONS.filter((option) => option.value !== "custom" || hasPalette);

  // Saved to the profile Space uses, so the choice follows the person into Space.
  const handleThemeChange = (value: string) => {
    setTheme(value);
    saveProfileTheme({ theme: value }).catch(() =>
      setToast({ type: TOAST_TYPE.ERROR, title: strings.appearance.saved_failed })
    );
  };

  const handleSignOut = () => signOut();

  const getSidebarMenuItems = () => (
    <Menu.Items
      className={cn(
        "shadow-lg absolute left-0 z-20 mt-1.5 flex w-52 flex-col divide-y divide-subtle rounded-popover border border-subtle bg-surface-1 px-1 py-2 text-11 outline-none",
        {
          "left-4": isSidebarCollapsed,
        }
      )}
    >
      <div className="flex flex-col gap-2.5 pb-2">
        <span className="truncate px-2 text-secondary">{currentUser?.email}</span>
      </div>
      <div className="flex flex-col py-2">
        <span className="px-2 pb-1 text-tertiary">{strings.appearance.theme}</span>
        {themeOptions.map((option) => (
          <Menu.Item
            key={option.value}
            as="button"
            type="button"
            aria-current={activeTheme === option.value ? "true" : undefined}
            className="flex w-full items-center gap-2 rounded-item px-2 py-1 hover:bg-layer-1-hover"
            onClick={() => handleThemeChange(option.value)}
          >
            <span
              aria-hidden
              className="size-3 flex-shrink-0 rounded-full border"
              style={{ borderColor: option.icon.border, background: option.icon.color1 }}
            />
            <span className="grow text-left">{option.i18n_label}</span>
            {activeTheme === option.value && <Check className="h-3.5 w-3.5" />}
          </Menu.Item>
        ))}
      </div>
      <div className="py-2">
        <form method="POST" action={`${API_BASE_URL}/api/instances/admins/sign-out/`} onSubmit={handleSignOut}>
          <input type="hidden" name="csrfmiddlewaretoken" value={csrfToken} />
          <Menu.Item
            as="button"
            type="submit"
            className="flex w-full items-center gap-2 rounded-item px-2 py-1 hover:bg-layer-1-hover"
          >
            <LogOut className="h-4 w-4 stroke-[1.5]" />
            Sign out
          </Menu.Item>
        </form>
      </div>
    </Menu.Items>
  );

  useEffect(() => {
    if (csrfToken === undefined)
      void authService.requestCSRFToken().then((data) => data?.csrf_token && setCsrfToken(data.csrf_token));
  }, [csrfToken]);

  return (
    <div className="flex max-h-header items-center gap-x-5 gap-y-2 border-b border-subtle px-4 py-2.5">
      <div className="h-full w-full truncate">
        <div
          className={`flex flex-grow items-center gap-x-2 truncate rounded-item ${
            isSidebarCollapsed ? "justify-center" : ""
          }`}
        >
          <Menu as="div" className="flex-shrink-0">
            <Menu.Button
              className={cn("sasaran-sentuh grid place-items-center outline-none", {
                "cursor-default": !isSidebarCollapsed,
              })}
            >
              <div className="flex size-8 flex-shrink-0 items-center justify-center rounded-item bg-layer-1">
                <UserCog2 className="size-5 text-primary" />
              </div>
            </Menu.Button>
            {isSidebarCollapsed && (
              <Transition
                as={Fragment}
                enter="transition ease-out duration-100"
                enterFrom="transform opacity-0 scale-95"
                enterTo="transform opacity-100 scale-100"
                leave="transition ease-in duration-75"
                leaveFrom="transform opacity-100 scale-100"
                leaveTo="transform opacity-0 scale-95"
              >
                {getSidebarMenuItems()}
              </Transition>
            )}
          </Menu>

          {!isSidebarCollapsed && (
            <div className="flex w-full gap-2">
              <h4 className="grow truncate text-body-md-medium text-primary">Instance admin</h4>
            </div>
          )}
        </div>
      </div>

      {!isSidebarCollapsed && currentUser && (
        <Menu as="div" className="relative flex-shrink-0">
          <Menu.Button className="sasaran-sentuh grid place-items-center outline-none">
            <Avatar
              name={currentUser.display_name}
              src={getFileURL(currentUser.avatar_url)}
              size={24}
              shape="square"
              className="!text-body-sm-medium"
            />
          </Menu.Button>

          <Transition
            as={Fragment}
            enter="transition ease-out duration-100"
            enterFrom="transform opacity-0 scale-95"
            enterTo="transform opacity-100 scale-100"
            leave="transition ease-in duration-75"
            leaveFrom="transform opacity-100 scale-100"
            leaveTo="transform opacity-0 scale-95"
          >
            {getSidebarMenuItems()}
          </Transition>
        </Menu>
      )}
    </div>
  );
});
