/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { index, layout, route } from "@react-router/dev/routes";
import type { RouteConfig, RouteConfigEntry } from "@react-router/dev/routes";

// Rute fitur Paradise (estimates, time tracking, dst.) SELALU
// terdaftar. Fitur itu dinyalakan/dimatikan Super Admin di God Mode saat aplikasi
// berjalan, jadi rute yang dibuang saat build tak bisa hidup lagi tanpa build
// ulang. Halaman yang modulnya mati dijaga ParadiseModuleGate (lib/paradise-modules.ts).
// Cycles, work item types, dan templates DICABUT (KEP-53): rutenya dibuang, jadi
// alamat lamanya jatuh ke 404.

export const coreRoutes: RouteConfigEntry[] = [
  // ========================================================================
  // USER MANAGEMENT ROUTES
  // ========================================================================

  // Home - Sign In
  layout("./(home)/layout.tsx", [index("./(home)/page.tsx")]),

  // Sign Up
  layout("./(all)/sign-up/layout.tsx", [route("sign-up", "./(all)/sign-up/page.tsx")]),

  // Account Routes - Password Management
  layout("./(all)/accounts/forgot-password/layout.tsx", [
    route("accounts/forgot-password", "./(all)/accounts/forgot-password/page.tsx"),
  ]),
  layout("./(all)/accounts/reset-password/layout.tsx", [
    route("accounts/reset-password", "./(all)/accounts/reset-password/page.tsx"),
  ]),
  layout("./(all)/accounts/set-password/layout.tsx", [
    route("accounts/set-password", "./(all)/accounts/set-password/page.tsx"),
  ]),

  // Paradise: ponsel menyetujui komputer masuk lewat QR (paradise/MASUK.md)
  layout("./(all)/qr/[token]/layout.tsx", [route("qr/:token", "./(all)/qr/[token]/page.tsx")]),

  // Create Workspace
  layout("./(all)/create-workspace/layout.tsx", [route("create-workspace", "./(all)/create-workspace/page.tsx")]),

  // Onboarding
  layout("./(all)/onboarding/layout.tsx", [route("onboarding", "./(all)/onboarding/page.tsx")]),

  // Invitations
  layout("./(all)/invitations/layout.tsx", [route("invitations", "./(all)/invitations/page.tsx")]),

  // Workspace Invitations
  layout("./(all)/workspace-invitations/layout.tsx", [
    route("workspace-invitations", "./(all)/workspace-invitations/page.tsx"),
  ]),

  // ========================================================================
  // ALL APP ROUTES
  // ========================================================================
  layout("./(all)/layout.tsx", [
    // Plaza Standby layar penuh (Paradise): di luar layout workspace dan (projects),
    // jadi tanpa navbar, sidebar, atau padding. Rute statis ini mengalahkan splat
    // `:workspaceSlug/plaza/*` di bawah.
    layout("./(all)/[workspaceSlug]/(layar-penuh)/plaza/standby/layout.tsx", [
      route(":workspaceSlug/plaza/standby", "./(all)/[workspaceSlug]/(layar-penuh)/plaza/standby/page.tsx"),
    ]),

    // ======================================================================
    // WORKSPACE-SCOPED ROUTES
    // ======================================================================
    layout("./(all)/[workspaceSlug]/layout.tsx", [
      // ====================================================================
      // PROJECTS APP SECTION - WORKSPACE LEVEL ROUTES
      // ====================================================================
      layout("./(all)/[workspaceSlug]/(projects)/layout.tsx", [
        // --------------------------------------------------------------------
        // WORKSPACE LEVEL ROUTES
        // --------------------------------------------------------------------

        // Workspace Home
        route(":workspaceSlug", "./(all)/[workspaceSlug]/(projects)/page.tsx"),

        // Route Active Cycles DIBUANG, sama alasannya dengan Billing di bawah:
        // di community edition seluruh halamannya HANYA berisi ajakan upgrade ke
        // tier berbayar (`ce/components/active-cycles/root.tsx` merender
        // `WorkspaceActiveCyclesUpgrade` dan tidak ada yang lain). Itemnya memang
        // tidak terdaftar di sidebar, tapi tanpa membuang route-nya halaman itu
        // masih bisa dibuka dengan mengetik URL.

        // KPI (Paradise): satu menu dengan empat tab. Analitik dan Dasbor Divisi memakai
        // halaman lamanya sebagai isi tab; URL lamanya dialihkan di bagian REDIRECT ROUTES.
        layout("./(all)/[workspaceSlug]/(projects)/kinerja/layout.tsx", [
          route(":workspaceSlug/kinerja", "./(all)/[workspaceSlug]/(projects)/kinerja/page.tsx"),
          route(
            ":workspaceSlug/kinerja/analitik/:tabId",
            "./(all)/[workspaceSlug]/(projects)/analytics/[tabId]/page.tsx"
          ),
          route(":workspaceSlug/kinerja/dasbor", "./(all)/[workspaceSlug]/(projects)/dashboard-divisi/page.tsx"),
          // Laporan progres mingguan (rangkuman Claude per orang dan rentang), tab KPI sejak 2.39.
          route(
            ":workspaceSlug/kinerja/laporan-progres",
            "./(all)/[workspaceSlug]/(projects)/laporan-progres/page.tsx"
          ),
        ]),

        // Initiatives (Paradise). Selalu terdaftar; dinyalakan/dimatikan Super Admin
        // di God Mode > Features dan dijaga ParadiseModuleGate di layout workspace.
        layout("./(all)/[workspaceSlug]/(projects)/initiatives/layout.tsx", [
          route(":workspaceSlug/initiatives", "./(all)/[workspaceSlug]/(projects)/initiatives/page.tsx"),
        ]),

        // Persetujuan semua departemen yang diawasi + permintaan lintas departemen
        // (Paradise, keputusan user 2026-11-20).
        layout("./(all)/[workspaceSlug]/(projects)/persetujuan/layout.tsx", [
          route(":workspaceSlug/persetujuan", "./(all)/[workspaceSlug]/(projects)/persetujuan/page.tsx"),
        ]),
        layout("./(all)/[workspaceSlug]/(projects)/tugas-lintas-divisi/layout.tsx", [
          route(
            ":workspaceSlug/tugas-lintas-divisi",
            "./(all)/[workspaceSlug]/(projects)/tugas-lintas-divisi/page.tsx"
          ),
        ]),

        // Obrolan antar-karyawan (Paradise)
        layout("./(all)/[workspaceSlug]/(projects)/chat/layout.tsx", [
          route(":workspaceSlug/chat", "./(all)/[workspaceSlug]/(projects)/chat/page.tsx"),
        ]),

        // Pengumuman (Paradise): muka lain kanal sistem Announcements.
        layout("./(all)/[workspaceSlug]/(projects)/pengumuman/layout.tsx", [
          route(":workspaceSlug/pengumuman", "./(all)/[workspaceSlug]/(projects)/pengumuman/page.tsx"),
        ]),

        // Wiki (Paradise).
        //
        // Punya layout sendiri, dan itu bukan soal rapi-rapian: selama Wiki
        // menumpang halaman daftar Pages sebuah project, kepalanya membawa
        // serta tombol buat halaman, breadcrumb project, dan Work Items. Wiki
        // bukan tempat mengerjakan tugas, jadi ia tidak boleh terlihat begitu.
        layout("./(all)/[workspaceSlug]/(projects)/wiki/layout.tsx", [
          route(":workspaceSlug/wiki", "./(all)/[workspaceSlug]/(projects)/wiki/page.tsx"),
          // Segmen statis `materi` didaftarkan LEBIH DULU dari `:folderId`
          // supaya react-router tidak pernah menganggap kata itu sebuah id.
          route(":workspaceSlug/wiki/materi/:assetId", "./(all)/[workspaceSlug]/(projects)/wiki/materi.tsx"),
          route(":workspaceSlug/wiki/trash", "./(all)/[workspaceSlug]/(projects)/wiki/trash.tsx"),
          route(":workspaceSlug/wiki/:folderId", "./(all)/[workspaceSlug]/(projects)/wiki/folder.tsx"),
        ]),

        // Plaza (Paradise): PlazaApp dari packages/plaza-ui merender rute anaknya
        // sendiri di bawah splat ini. Lihat paradise/PLAZA.md.
        layout("./(all)/[workspaceSlug]/(projects)/plaza/layout.tsx", [
          route(":workspaceSlug/plaza/*", "./(all)/[workspaceSlug]/(projects)/plaza/page.tsx"),
        ]),

        // Browse
        layout("./(all)/[workspaceSlug]/(projects)/browse/[workItem]/layout.tsx", [
          route(":workspaceSlug/browse/:workItem", "./(all)/[workspaceSlug]/(projects)/browse/[workItem]/page.tsx"),
        ]),

        // Drafts
        layout("./(all)/[workspaceSlug]/(projects)/drafts/layout.tsx", [
          route(":workspaceSlug/drafts", "./(all)/[workspaceSlug]/(projects)/drafts/page.tsx"),
        ]),

        // Notifications
        layout("./(all)/[workspaceSlug]/(projects)/notifications/layout.tsx", [
          route(":workspaceSlug/notifications", "./(all)/[workspaceSlug]/(projects)/notifications/page.tsx"),
        ]),

        // Profile
        layout("./(all)/[workspaceSlug]/(projects)/profile/[userId]/layout.tsx", [
          route(":workspaceSlug/profile/:userId", "./(all)/[workspaceSlug]/(projects)/profile/[userId]/page.tsx"),
          route(
            ":workspaceSlug/profile/:userId/:profileViewId",
            "./(all)/[workspaceSlug]/(projects)/profile/[userId]/[profileViewId]/page.tsx"
          ),
          route(
            ":workspaceSlug/profile/:userId/activity",
            "./(all)/[workspaceSlug]/(projects)/profile/[userId]/activity/page.tsx"
          ),
          // Kustomisasi Paradise: tab Calendar.
          // Segmen statis, jadi ia menang atas `:profileViewId` di atas.
          route(
            ":workspaceSlug/profile/:userId/calendar",
            "./(all)/[workspaceSlug]/(projects)/profile/[userId]/calendar/page.tsx"
          ),
        ]),

        // Stickies
        layout("./(all)/[workspaceSlug]/(projects)/stickies/layout.tsx", [
          route(":workspaceSlug/stickies", "./(all)/[workspaceSlug]/(projects)/stickies/page.tsx"),
        ]),

        // Quick links (Paradise). Dulu widget di Home, sekarang menu & halaman sendiri.
        layout("./(all)/[workspaceSlug]/(projects)/quick-links/layout.tsx", [
          route(":workspaceSlug/quick-links", "./(all)/[workspaceSlug]/(projects)/quick-links/page.tsx"),
        ]),

        // Workspace Views
        layout("./(all)/[workspaceSlug]/(projects)/workspace-views/layout.tsx", [
          route(":workspaceSlug/workspace-views", "./(all)/[workspaceSlug]/(projects)/workspace-views/page.tsx"),
          route(
            ":workspaceSlug/workspace-views/:globalViewId",
            "./(all)/[workspaceSlug]/(projects)/workspace-views/[globalViewId]/page.tsx"
          ),
        ]),

        // Archived Projects
        layout("./(all)/[workspaceSlug]/(projects)/projects/(detail)/archives/layout.tsx", [
          route(
            ":workspaceSlug/projects/archives",
            "./(all)/[workspaceSlug]/(projects)/projects/(detail)/archives/page.tsx"
          ),
        ]),

        // --------------------------------------------------------------------
        // PROJECT LEVEL ROUTES
        // --------------------------------------------------------------------

        // Project List
        layout("./(all)/[workspaceSlug]/(projects)/projects/(list)/layout.tsx", [
          route(":workspaceSlug/projects", "./(all)/[workspaceSlug]/(projects)/projects/(list)/page.tsx"),
        ]),

        // Project Detail
        layout("./(all)/[workspaceSlug]/(projects)/projects/(detail)/[projectId]/layout.tsx", [
          // Project Issues List
          layout("./(all)/[workspaceSlug]/(projects)/projects/(detail)/[projectId]/issues/(list)/layout.tsx", [
            route(
              ":workspaceSlug/projects/:projectId/issues",
              "./(all)/[workspaceSlug]/(projects)/projects/(detail)/[projectId]/issues/(list)/page.tsx"
            ),
          ]),
          // Issue Detail
          route(
            ":workspaceSlug/projects/:projectId/issues/:issueId",
            "./(all)/[workspaceSlug]/(projects)/projects/(detail)/[projectId]/issues/(detail)/[issueId]/page.tsx"
          ),

          // Module Detail
          layout("./(all)/[workspaceSlug]/(projects)/projects/(detail)/[projectId]/modules/(detail)/layout.tsx", [
            route(
              ":workspaceSlug/projects/:projectId/modules/:moduleId",
              "./(all)/[workspaceSlug]/(projects)/projects/(detail)/[projectId]/modules/(detail)/[moduleId]/page.tsx"
            ),
          ]),

          // Modules List
          layout("./(all)/[workspaceSlug]/(projects)/projects/(detail)/[projectId]/modules/(list)/layout.tsx", [
            route(
              ":workspaceSlug/projects/:projectId/modules",
              "./(all)/[workspaceSlug]/(projects)/projects/(detail)/[projectId]/modules/(list)/page.tsx"
            ),
          ]),

          // View Detail
          layout("./(all)/[workspaceSlug]/(projects)/projects/(detail)/[projectId]/views/(detail)/layout.tsx", [
            route(
              ":workspaceSlug/projects/:projectId/views/:viewId",
              "./(all)/[workspaceSlug]/(projects)/projects/(detail)/[projectId]/views/(detail)/[viewId]/page.tsx"
            ),
          ]),

          // Views List
          layout("./(all)/[workspaceSlug]/(projects)/projects/(detail)/[projectId]/views/(list)/layout.tsx", [
            route(
              ":workspaceSlug/projects/:projectId/views",
              "./(all)/[workspaceSlug]/(projects)/projects/(detail)/[projectId]/views/(list)/page.tsx"
            ),
          ]),

          // Page Detail
          layout("./(all)/[workspaceSlug]/(projects)/projects/(detail)/[projectId]/pages/(detail)/layout.tsx", [
            route(
              ":workspaceSlug/projects/:projectId/pages/:pageId",
              "./(all)/[workspaceSlug]/(projects)/projects/(detail)/[projectId]/pages/(detail)/[pageId]/page.tsx"
            ),
          ]),

          // Pages List
          layout("./(all)/[workspaceSlug]/(projects)/projects/(detail)/[projectId]/pages/(list)/layout.tsx", [
            route(
              ":workspaceSlug/projects/:projectId/pages",
              "./(all)/[workspaceSlug]/(projects)/projects/(detail)/[projectId]/pages/(list)/page.tsx"
            ),
          ]),
          // Intake list
          layout("./(all)/[workspaceSlug]/(projects)/projects/(detail)/[projectId]/intake/layout.tsx", [
            route(
              ":workspaceSlug/projects/:projectId/intake",
              "./(all)/[workspaceSlug]/(projects)/projects/(detail)/[projectId]/intake/page.tsx"
            ),
          ]),
          // Persetujuan staf (Paradise): antrean per divisi,
          // di sebelah Issues/Intake. Menggantikan halaman workspace terpisah.
          layout("./(all)/[workspaceSlug]/(projects)/projects/(detail)/[projectId]/persetujuan/layout.tsx", [
            route(
              ":workspaceSlug/projects/:projectId/persetujuan",
              "./(all)/[workspaceSlug]/(projects)/projects/(detail)/[projectId]/persetujuan/page.tsx"
            ),
          ]),
          // Materi Wiki departemen (Paradise KEP-97), dijaga modul Wiki.
          layout("./(all)/[workspaceSlug]/(projects)/projects/(detail)/[projectId]/materials/layout.tsx", [
            route(
              ":workspaceSlug/projects/:projectId/materials",
              "./(all)/[workspaceSlug]/(projects)/projects/(detail)/[projectId]/materials/page.tsx"
            ),
          ]),
        ]),

        // Project Archives - Issues, Cycles, Modules
        // Project Archives - Issues - List
        layout("./(all)/[workspaceSlug]/(projects)/projects/(detail)/[projectId]/archives/issues/(list)/layout.tsx", [
          route(
            ":workspaceSlug/projects/:projectId/archives/issues",
            "./(all)/[workspaceSlug]/(projects)/projects/(detail)/[projectId]/archives/issues/(list)/page.tsx"
          ),
        ]),

        // Project Archives - Issues - Detail
        layout("./(all)/[workspaceSlug]/(projects)/projects/(detail)/[projectId]/archives/issues/(detail)/layout.tsx", [
          route(
            ":workspaceSlug/projects/:projectId/archives/issues/:archivedIssueId",
            "./(all)/[workspaceSlug]/(projects)/projects/(detail)/[projectId]/archives/issues/(detail)/[archivedIssueId]/page.tsx"
          ),
        ]),

        // Project Archives - Modules
        layout("./(all)/[workspaceSlug]/(projects)/projects/(detail)/[projectId]/archives/modules/layout.tsx", [
          route(
            ":workspaceSlug/projects/:projectId/archives/modules",
            "./(all)/[workspaceSlug]/(projects)/projects/(detail)/[projectId]/archives/modules/page.tsx"
          ),
        ]),
      ]),

      // ====================================================================
      // SETTINGS SECTION
      // ====================================================================
      layout("./(all)/[workspaceSlug]/(settings)/layout.tsx", [
        // --------------------------------------------------------------------
        // WORKSPACE SETTINGS
        // --------------------------------------------------------------------

        layout("./(all)/[workspaceSlug]/(settings)/settings/(workspace)/layout.tsx", [
          route(":workspaceSlug/settings", "./(all)/[workspaceSlug]/(settings)/settings/(workspace)/page.tsx"),
          route(
            ":workspaceSlug/settings/members",
            "./(all)/[workspaceSlug]/(settings)/settings/(workspace)/members/page.tsx"
          ),
          // Route billing DIBUANG bersama tab-nya: halaman perbandingan tier
          // berlangganan upstream. Kalau route-nya ditinggal, halamannya masih
          // bisa dibuka dengan mengetik URL walau tabnya sudah hilang.
          route(
            ":workspaceSlug/settings/exports",
            "./(all)/[workspaceSlug]/(settings)/settings/(workspace)/exports/page.tsx"
          ),
          route(
            ":workspaceSlug/settings/webhooks",
            "./(all)/[workspaceSlug]/(settings)/settings/(workspace)/webhooks/page.tsx"
          ),
          route(
            ":workspaceSlug/settings/webhooks/:webhookId",
            "./(all)/[workspaceSlug]/(settings)/settings/(workspace)/webhooks/[webhookId]/page.tsx"
          ),
        ]),

        // --------------------------------------------------------------------
        // PROJECT SETTINGS
        // --------------------------------------------------------------------

        layout("./(all)/[workspaceSlug]/(settings)/settings/projects/layout.tsx", [
          // No Projects available page
          route(":workspaceSlug/settings/projects", "./(all)/[workspaceSlug]/(settings)/settings/projects/page.tsx"),
          layout("./(all)/[workspaceSlug]/(settings)/settings/projects/[projectId]/layout.tsx", [
            // Project Settings
            route(
              ":workspaceSlug/settings/projects/:projectId",
              "./(all)/[workspaceSlug]/(settings)/settings/projects/[projectId]/page.tsx"
            ),
            // Project Members
            route(
              ":workspaceSlug/settings/projects/:projectId/members",
              "./(all)/[workspaceSlug]/(settings)/settings/projects/[projectId]/members/page.tsx"
            ),
            // Project Features
            route(
              ":workspaceSlug/settings/projects/:projectId/features/modules",
              "./(all)/[workspaceSlug]/(settings)/settings/projects/[projectId]/features/modules/page.tsx"
            ),
            route(
              ":workspaceSlug/settings/projects/:projectId/features/views",
              "./(all)/[workspaceSlug]/(settings)/settings/projects/[projectId]/features/views/page.tsx"
            ),
            route(
              ":workspaceSlug/settings/projects/:projectId/features/pages",
              "./(all)/[workspaceSlug]/(settings)/settings/projects/[projectId]/features/pages/page.tsx"
            ),
            route(
              ":workspaceSlug/settings/projects/:projectId/features/intake",
              "./(all)/[workspaceSlug]/(settings)/settings/projects/[projectId]/features/intake/page.tsx"
            ),
            // Project States
            route(
              ":workspaceSlug/settings/projects/:projectId/states",
              "./(all)/[workspaceSlug]/(settings)/settings/projects/[projectId]/states/page.tsx"
            ),
            // Project Labels
            route(
              ":workspaceSlug/settings/projects/:projectId/labels",
              "./(all)/[workspaceSlug]/(settings)/settings/projects/[projectId]/labels/page.tsx"
            ),
            // Project Estimates
            route(
              ":workspaceSlug/settings/projects/:projectId/estimates",
              "./(all)/[workspaceSlug]/(settings)/settings/projects/[projectId]/estimates/page.tsx"
            ),
            // Trashbin per project (Paradise), pasangan TPA di God Mode
            route(
              ":workspaceSlug/settings/projects/:projectId/trash",
              "./(all)/[workspaceSlug]/(settings)/settings/projects/[projectId]/trash/page.tsx"
            ),
            // Project Automations
            layout("./(all)/[workspaceSlug]/(settings)/settings/projects/[projectId]/automations/layout.tsx", [
              route(
                ":workspaceSlug/settings/projects/:projectId/automations",
                "./(all)/[workspaceSlug]/(settings)/settings/projects/[projectId]/automations/page.tsx"
              ),
            ]),
          ]),
        ]),
      ]),
    ]),
    // ======================================================================
    // STANDALONE ROUTES (outside workspace context)
    // ======================================================================

    // --------------------------------------------------------------------
    // PROFILE SETTINGS
    // --------------------------------------------------------------------

    layout("./(all)/settings/profile/layout.tsx", [
      route("settings/profile/:profileTabId", "./(all)/settings/profile/[profileTabId]/page.tsx"),
    ]),
  ]),

  // ========================================================================
  // REDIRECT ROUTES
  // ========================================================================
  // Legacy URL redirects for backward compatibility

  // --------------------------------------------------------------------
  // REDIRECT ROUTES
  // --------------------------------------------------------------------

  // Project settings redirect: /:workspaceSlug/projects/:projectId/settings/:path*
  // → /:workspaceSlug/settings/projects/:projectId/:path*
  route(":workspaceSlug/projects/:projectId/settings/*", "routes/redirects/core/project-settings.tsx"),

  // Analytics, Dashboard Divisi, dan Dashboards sekarang tab di halaman KPI (/kinerja).
  // /:workspaceSlug/analytics[/:tabId] → /:workspaceSlug/kinerja/analitik/:tabId
  route(":workspaceSlug/analytics", "routes/redirects/core/analytics.tsx"),
  route(":workspaceSlug/analytics/:tabId", "routes/redirects/core/analytics-tab.tsx"),
  // /:workspaceSlug/dashboard-divisi, /:workspaceSlug/dashboards → /:workspaceSlug/kinerja/dasbor
  route(":workspaceSlug/dashboard-divisi", "routes/redirects/core/dashboard-divisi.tsx"),
  route(":workspaceSlug/dashboards", "routes/redirects/core/dashboards.tsx"),
  // /:workspaceSlug/laporan-progres → /:workspaceSlug/kinerja/laporan-progres (tab KPI sejak 2.39)
  route(":workspaceSlug/laporan-progres", "routes/redirects/core/laporan-progres.tsx"),

  // API tokens redirect: /:workspaceSlug/settings/api-tokens
  // → /settings/profile/api-tokens
  route(":workspaceSlug/settings/api-tokens", "routes/redirects/core/api-tokens.tsx"),

  // Inbox redirect: /:workspaceSlug/projects/:projectId/inbox
  // → /:workspaceSlug/projects/:projectId/intake
  route(":workspaceSlug/projects/:projectId/inbox", "routes/redirects/core/inbox.tsx"),

  // Sign-up redirects
  route("accounts/sign-up", "routes/redirects/core/accounts-signup.tsx"),

  // Sign-in redirects (all redirect to home page)
  route("sign-in", "routes/redirects/core/sign-in.tsx"),
  route("signin", "routes/redirects/core/signin.tsx"),
  route("login", "routes/redirects/core/login.tsx"),

  // Register redirect
  route("register", "routes/redirects/core/register.tsx"),

  // Profile settings redirects
  route("profile/*", "routes/redirects/core/profile-settings.tsx"),

  // Account settings redirects
  route(":workspaceSlug/settings/account/*", "routes/redirects/core/workspace-account-settings.tsx"),
] satisfies RouteConfig;
