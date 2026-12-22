/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: grup Plaza di sidebar workspace
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useEffect } from "react";
import { observer } from "mobx-react";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { Disclosure, Transition } from "@headlessui/react";
// plane imports
import { plazaNavFor } from "@plaza/ui/nav";
import { useTranslation } from "@plane/i18n";
import { ChevronRightIcon } from "@plane/propel/icons";
import { cn } from "@plane/utils";
// components
import { NavFavoriteToggle } from "@/components/navigation/nav-favorite-toggle";
import { PlazaNavIcon } from "@/components/plaza/plaza-nav-icon";
import { plazaLabel } from "@/components/plaza/plaza-label";
import { SidebarNavItem } from "@/components/sidebar/sidebar-navigation";
// hooks
import { useAppTheme } from "@/hooks/store/use-app-theme";
import { usePlazaAvailability } from "@/hooks/use-plaza";
import useLocalStorage from "@/hooks/use-local-storage";
import { plazaNavKey } from "@/lib/nav-config";

/** Halaman Plaza aktif bila path-nya sama, atau path anak darinya ("/" hanya tepat sama). */
export const isPlazaItemActive = (pathname: string, base: string, itemPath: string) => {
  const current = pathname.replace(/\/+$/, "");
  if (itemPath === "/") return current === base;
  const target = `${base}${itemPath}`;
  return current === target || current.startsWith(`${target}/`);
};

/**
 * Plaza tidak punya navigasi sendiri di dalam halamannya, jadi area-areanya
 * (`plazaNav`) tampil di sini sebagai grup yang bisa dilipat, sejajar grup
 * Workspace. Terbuka secara bawaan seperti semua grup sidebar (permintaan user,
 * 2.39); terbuka sendiri lagi begitu orangnya masuk halaman Plaza.
 * Tidak tampil sama sekali bila Plaza tidak dipasang atau dimatikan untuk akun ini.
 */
export const SidebarPlazaMenu = observer(function SidebarPlazaMenu() {
  const { t } = useTranslation();
  const pathname = usePathname();
  const { workspaceSlug } = useParams();
  const { toggleSidebar } = useAppTheme();
  const { availability, features } = usePlazaAvailability();
  const { setValue: setOpen, storedValue: isOpen } = useLocalStorage<boolean>("is_plaza_menu_open", true);

  const base = `/${workspaceSlug?.toString() ?? ""}/plaza`;
  const isOnPlaza = pathname === base || pathname.startsWith(`${base}/`);

  // Hanya saat masuk ke Plaza, supaya orang tetap bisa melipatnya di halaman Plaza.
  useEffect(() => {
    if (isOnPlaza) setOpen(true);
  }, [isOnPlaza, setOpen]);

  // Gangguan sementara (503, jaringan) tetap menampilkan menu: halamannya yang menjelaskan.
  if (availability !== "available" && availability !== "error") return null;
  // Plaza has no Home of its own (its widgets are on Space's home): with every area off, no group.
  const areas = plazaNavFor(features);
  if (areas.length === 0) return null;

  const handleLinkClick = () => {
    if (window.innerWidth < 1024) toggleSidebar();
  };

  return (
    <Disclosure as="div" className="flex flex-col" defaultOpen={!!isOpen}>
      <div className="group flex w-full items-center justify-between rounded-sm px-2 py-1.5 text-placeholder hover:bg-layer-transparent-hover">
        <Disclosure.Button
          as="button"
          type="button"
          className="flex min-w-0 flex-1 items-center gap-1 text-left text-13 font-semibold whitespace-nowrap text-placeholder"
          onClick={() => setOpen(!isOpen)}
        >
          <span className="truncate text-13 font-semibold">{t("plaza.title")}</span>
        </Disclosure.Button>
        <div className="pointer-events-none flex items-center opacity-0 group-hover:pointer-events-auto group-hover:opacity-100">
          <Disclosure.Button
            as="button"
            type="button"
            className="flex-shrink-0 rounded-sm p-0.5 hover:bg-layer-1"
            onClick={() => setOpen(!isOpen)}
            aria-label={t("plaza.title")}
          >
            <ChevronRightIcon className={cn("size-3 flex-shrink-0 transition-all", { "rotate-90": isOpen })} />
          </Disclosure.Button>
        </div>
      </div>
      <Transition
        show={!!isOpen}
        enter="transition duration-100 ease-out"
        enterFrom="transform scale-95 opacity-0"
        enterTo="transform scale-100 opacity-100"
        leave="transition duration-75 ease-out"
        leaveFrom="transform scale-100 opacity-100"
        leaveTo="transform scale-95 opacity-0"
      >
        {isOpen && (
          <Disclosure.Panel as="div" className="flex flex-col gap-0.5" static>
            {areas.map((item) => (
              <div key={item.key} className="group/nav-row flex items-center gap-0.5">
                <Link href={`${base}${item.path}`} onClick={handleLinkClick} className="min-w-0 flex-1">
                  <SidebarNavItem isActive={isPlazaItemActive(pathname, base, item.path)}>
                    <div className="flex min-w-0 items-center gap-1.5 py-[1px]">
                      <span className="flex shrink-0 items-center">
                        <PlazaNavIcon name={item.icon} />
                      </span>
                      <p className="truncate text-13 leading-5 font-medium" title={plazaLabel(t, item)}>
                        {plazaLabel(t, item)}
                      </p>
                    </div>
                  </SidebarNavItem>
                </Link>
                <NavFavoriteToggle itemKey={plazaNavKey(item.path)} label={plazaLabel(t, item)} variant="sidebar" />
              </div>
            ))}
          </Disclosure.Panel>
        )}
      </Transition>
    </Disclosure>
  );
});
