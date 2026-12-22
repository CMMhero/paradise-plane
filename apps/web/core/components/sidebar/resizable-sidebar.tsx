/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { Dispatch, ReactElement, SetStateAction } from "react";
import React, { useCallback, useEffect, useState, useRef } from "react";
// helpers
import { usePlatformOS } from "@plane/hooks";
import { cn } from "@plane/utils";

interface ResizableSidebarProps {
  showPeek?: boolean;
  togglePeek: (value?: boolean) => void;
  isCollapsed?: boolean;
  width: number;
  setWidth: Dispatch<SetStateAction<number>>;
  defaultWidth?: number;
  minWidth?: number;
  maxWidth?: number;
  defaultCollapsed?: boolean;
  peekDuration?: number;
  toggleCollapsed: (value?: boolean) => void;
  onWidthChange?: (width: number) => void;
  onCollapsedChange?: (collapsed: boolean) => void;
  className?: string;
  children?: ReactElement;
  extendedSidebar?: ReactElement;
  isAnyExtendedSidebarExpanded?: boolean;
  isAnySidebarDropdownOpen?: boolean;
}

export function ResizableSidebar({
  showPeek = false,
  togglePeek,
  peekDuration = 500,
  isCollapsed = false,
  toggleCollapsed: toggleCollapsedProp,
  onCollapsedChange,
  width,
  setWidth,
  onWidthChange,
  minWidth = 236,
  maxWidth = 350,
  className = "",
  children,
  extendedSidebar,
  isAnyExtendedSidebarExpanded = false,
  isAnySidebarDropdownOpen = false,
}: ResizableSidebarProps) {
  // states
  const [isResizing, setIsResizing] = useState(false);
  const [isHoveringTrigger, setIsHoveringTrigger] = useState(false);
  // refs
  const peekTimeoutRef = useRef<ReturnType<typeof setTimeout>>();
  const initialWidthRef = useRef<number>(0);
  const initialMouseXRef = useRef<number>(0);
  // hooks
  // `isLayarSempit`, BUKAN `isMobile`. Keduanya beda pertanyaan: `isMobile`
  // menjawab "hover bisa diandalkan atau tidak", sidebar menanyakan "ruangnya
  // cukup atau tidak". Memakai yang keliru di sini membuat iPad mendatar 1024px
  // diberi sidebar melayang padahal muat menempel, sementara jendela desktop
  // yang dikecilkan jadi 700px tetap dipaksa menempel lalu menggencet isinya.
  const { isLayarSempit } = usePlatformOS();
  // handlers
  const setShowPeek = useCallback(
    (value: boolean) => {
      togglePeek(value);
    },
    [togglePeek]
  );

  const handleResize = useCallback(
    (e: MouseEvent) => {
      if (!isResizing) return;

      const deltaX = e.clientX - initialMouseXRef.current;
      const newWidth = Math.min(Math.max(initialWidthRef.current + deltaX, minWidth), maxWidth);
      setWidth(newWidth);
    },
    [isResizing, minWidth, maxWidth, setWidth]
  );

  const startResizing = useCallback(
    (e: React.MouseEvent) => {
      setIsResizing(true);
      initialWidthRef.current = width;
      initialMouseXRef.current = e.clientX;
    },
    [width]
  );

  const stopResizing = useCallback(() => {
    setIsResizing(false);
  }, []);

  const toggleCollapsed = useCallback(() => {
    toggleCollapsedProp();
    setShowPeek(false);
    setIsHoveringTrigger(false);
    if (peekTimeoutRef.current) {
      clearTimeout(peekTimeoutRef.current);
    }
  }, [toggleCollapsedProp, setShowPeek]);

  const handlePeekEnter = useCallback(() => {
    if (isCollapsed && showPeek) {
      if (peekTimeoutRef.current) {
        clearTimeout(peekTimeoutRef.current);
      }
    }
  }, [isCollapsed, showPeek]);

  const handlePeekLeave = useCallback(() => {
    if (isCollapsed && !isAnyExtendedSidebarExpanded && !isAnySidebarDropdownOpen) {
      peekTimeoutRef.current = setTimeout(() => {
        setShowPeek(false);
      }, peekDuration);
    }
  }, [isCollapsed, peekDuration, setShowPeek, isAnyExtendedSidebarExpanded, isAnySidebarDropdownOpen]);

  // Set up event listeners for resizing
  useEffect(() => {
    if (isResizing) {
      document.addEventListener("mousemove", handleResize);
      document.addEventListener("mouseup", stopResizing);
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";
    }

    return () => {
      document.removeEventListener("mousemove", handleResize);
      document.removeEventListener("mouseup", stopResizing);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
  }, [isResizing, handleResize, stopResizing]);

  // Clean up timeout on unmount
  useEffect(
    () => () => {
      if (peekTimeoutRef.current) {
        clearTimeout(peekTimeoutRef.current);
      }
    },
    []
  );

  useEffect(() => {
    if (!isAnySidebarDropdownOpen && isCollapsed && isHoveringTrigger) {
      handlePeekLeave();
    }
    // Dibungkam, BUKAN diperbaiki. `isCollapsed` dan `isHoveringTrigger` di sini
    // dibaca sebagai SYARAT, bukan sebagai pemicu; memasukkannya ke dependency
    // array membuat efek ini ikut berjalan saat tetikus bergerak di atas pemicu
    // peek, dan itu perilaku yang berbeda. Perilaku upstream sengaja dibiarkan
    // apa adanya. Komentar ini ada karena gerbang oxlint memakai --deny-warnings,
    // jadi peringatan lama ikut menghalangi commit yang menyentuh berkas ini.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [isAnySidebarDropdownOpen]);

  useEffect(() => {
    if (!isAnyExtendedSidebarExpanded && isCollapsed && isHoveringTrigger) {
      handlePeekLeave();
    }
    // Dibungkam, BUKAN diperbaiki. `isCollapsed` dan `isHoveringTrigger` di sini
    // dibaca sebagai SYARAT, bukan sebagai pemicu; memasukkannya ke dependency
    // array membuat efek ini ikut berjalan saat tetikus bergerak di atas pemicu
    // peek, dan itu perilaku yang berbeda. Perilaku upstream sengaja dibiarkan
    // apa adanya. Komentar ini ada karena gerbang oxlint memakai --deny-warnings,
    // jadi peringatan lama ikut menghalangi commit yang menyentuh berkas ini.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [isAnyExtendedSidebarExpanded]);

  // Reset peek when sidebar is expanded
  useEffect(() => {
    if (!isCollapsed) {
      setShowPeek(false);
      setIsHoveringTrigger(false);
      if (peekTimeoutRef.current) {
        clearTimeout(peekTimeoutRef.current);
      }
    }
  }, [isCollapsed, setShowPeek]);

  // Call external handlers when state changes
  useEffect(() => {
    onWidthChange?.(width);
  }, [width, onWidthChange]);

  // Hanya gema perubahan sungguhan. Gema saat mount menimpa keadaan "tertutup" yang
  // baru dipasang SidebarWrapper di layar sempit (default `false` di atas), jadi
  // pada kunjungan pertama di HP sidebar malah terbuka menutupi halaman.
  const lastCollapsedRef = useRef(isCollapsed);
  useEffect(() => {
    if (lastCollapsedRef.current === isCollapsed) return;
    lastCollapsedRef.current = isCollapsed;
    onCollapsedChange?.(isCollapsed);
  }, [isCollapsed, onCollapsedChange]);

  return (
    <>
      {/* Main Sidebar */}
      <aside
        id="main-sidebar"
        className={cn(
          "z-20 h-full border-r border-subtle bg-surface-1",
          !isResizing && "transition-all duration-300 ease-in-out",
          isCollapsed ? "w-0 translate-x-[-100%] opacity-0" : "translate-x-0 opacity-100",
          isLayarSempit && "absolute z-30",
          className
        )}
        style={{
          // `min(..., 100vw - 2rem)`: lebar tersimpan (sampai 350px) tak boleh melebihi layar 320px.
          width: isCollapsed ? "0px" : `min(${width}px, calc(100vw - 2rem))`,
          minWidth: isCollapsed ? "0px" : `min(${width}px, calc(100vw - 2rem))`,
          maxWidth: isCollapsed ? "0px" : `min(${width}px, calc(100vw - 2rem))`,
        }}
        aria-label="Main sidebar"
        data-prevent-outside-click={isLayarSempit}
      >
        <div
          className={cn(
            "group/sidebar relative flex h-full w-full flex-col overflow-hidden bg-surface-1 pt-3",
            isAnyExtendedSidebarExpanded && "rounded-none"
          )}
        >
          {children}

          {/* Resize Handle */}
          <div
            className={cn(
              "absolute z-[20] h-full w-1 cursor-ew-resize transition-all duration-200",
              !isResizing && "hover:bg-surface-2",
              isResizing && "w-1.5 bg-layer-1",
              "top-0 right-0"
            )}
            // onDoubleClick toggle sidebar
            onDoubleClick={() => toggleCollapsed()}
            onMouseDown={(e) => startResizing(e)}
            // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- <hr> membawa gaya bawaan dan tak bisa dipakai sebagai pegangan seret
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize sidebar"
            // separator yang bisa difokus wajib membawa nilainya (lebar sidebar saat ini)
            aria-valuenow={Math.round(width)}
            aria-valuemin={minWidth}
            aria-valuemax={maxWidth}
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                toggleCollapsed();
              }
            }}
          />
        </div>
      </aside>
      {/* Peek View */}
      {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- hover hanya untuk membuka/menutup pratinjau, bukan aksi utama */}
      <aside
        className={cn(
          "shadow-sm absolute left-0 z-20 h-full bg-surface-1",
          !isResizing && "transition-all duration-300 ease-in-out",
          isCollapsed && showPeek ? "translate-x-0 opacity-100" : "translate-x-[-100%] opacity-0",
          "pointer-events-none",
          isCollapsed && showPeek && "pointer-events-auto",
          !showPeek ? "w-0" : "w-full"
        )}
        style={{
          width: `min(${width}px, calc(100vw - 2rem))`,
        }}
        onMouseEnter={handlePeekEnter}
        onMouseLeave={handlePeekLeave}
        aria-label="Sidebar peek view"
      >
        <div
          className={cn(
            "group/sidebar relative z-20 flex h-full w-full flex-col overflow-hidden bg-surface-1 pt-4",
            "self-center rounded-md rounded-tl-none rounded-bl-none border-r border-subtle",
            isAnyExtendedSidebarExpanded && "rounded-none"
          )}
        >
          {children}
          {/* Resize Handle */}
          <div
            className={cn(
              "absolute z-[20] h-full w-1 cursor-ew-resize transition-all duration-200",
              !isResizing && "hover:bg-surface-2",
              isResizing && "bg-layer-1",
              "top-0 right-0"
            )}
            // onDoubleClick toggle sidebar
            onDoubleClick={() => toggleCollapsed()}
            onMouseDown={(e) => startResizing(e)}
            // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- <hr> membawa gaya bawaan dan tak bisa dipakai sebagai pegangan seret
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize sidebar"
            // separator yang bisa difokus wajib membawa nilainya (lebar sidebar saat ini)
            aria-valuenow={Math.round(width)}
            aria-valuemin={minWidth}
            aria-valuemax={maxWidth}
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                toggleCollapsed();
              }
            }}
          />
        </div>
      </aside>

      {/* Extended Sidebar */}
      {extendedSidebar}
    </>
  );
}
