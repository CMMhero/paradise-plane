# Menu audit (2.39)

This is an audit of every navigation surface in Space and the simpler structure that replaced it.
It covers the workspace sidebar, the department submenu, pinned menus (Customize navigation and
God Mode > People), the Home page, the user menu, the mobile bar and More menu, and the command
palette. The registry behind all of them is `packages/constants/src/paradise-navigation.ts`.

## Decisions honoured

These come from `CHANGELOG.md` and code comments. None of them was reversed.

- One KPI menu with tabs (2.10.0). Analytics, Dashboards and KPI became tabs. The old URLs still
  redirect.
- Chat and Announcements sit in the top group, above Workspace, and are always shown (2.12.1).
- The "Departments" item was removed from the Workspace group because the department list
  duplicates it (2.12.1). Only God Mode can hide the department list.
- Members can hide Workspace menus in Customize navigation, and God Mode sets the defaults for new
  members (2.21, migration `0199`).
- The workspace Approvals page is for people who can decide. Staff never see it (decision of
  2026-11-20).
- Cross-department requests have their own page that everyone can reach (2026-11-20).
- Cycles are removed (KEP-53). Time tracking and estimates are off (30 Oct 2026).
- Favorites come first in the sidebar, and every group and department submenu starts expanded
  (user request, this release).

## Current tree (before)

What a normal member (staff, every module on) saw in the sidebar, top to bottom:

```
Favorites                         (collapsible, moved to the top in this release)
Home                              /
Stickies         personal pin     /stickies
Your work        personal pin     /profile/<me>
Drafts           personal pin     /drafts
Quick links      personal pin     /quick-links
Chat             always shown     /chat
Announcements    always shown     /pengumuman
Workspace  (collapsible)
  Views          admin only       /workspace-views
  KPI                             /kinerja  (tabs: KPI, Analytics*, Division dashboard*)
  Progress report                 /laporan-progres
  Initiatives    module off       /initiatives
  Approvals      deciders only    /persetujuan
  Requests                        /tugas-lintas-divisi
  Wiki                            /wiki
  Archives       admin only       /projects/archives
Plaza  (collapsible, closed)      Arena, Games, Collection, Focus, Lobby, Radio, Display, Profile
Departments (division > department)
  <department>   Work items, Modules, Views, Pages, Intake, Approvals, Materials
```

A staff member saw 11 top-level links plus 8 Plaza areas, and an approver saw 12.

Other surfaces:

- **Top bar:** Inbox (notifications popover), Focus, Radio, Lobby, Standby, More (three dots).
- **User menu:** Settings, Preferences, Sign out, God Mode.
- **Mobile bar and More menu:** any destination from `useNavDestinations` (every item above plus
  Plaza areas and the Favorites sheet), with starred "favorite menus".
- **Home page:** a bento board with Stickies, Quick links, Announcements, Recents, Needs attention,
  Changelog, My work, Inbox, Favorites and Cycles tiles, plus Plaza widgets.
- **Command palette "Go to":** one command per destination (Home, Inbox, Your work, Drafts,
  Archives, Analytics, every Paradise menu, every department tab).
- **Customize navigation:** a Personal list (Stickies, Your work, Drafts, Quick links) and a
  Workspace list (every Workspace item), each with a checkbox and a drag handle.
- **God Mode > People > navigation:** one switch per stored preference key: your_work, stickies,
  drafts, quick_links, departments, views, analytics, dashboard_divisi, kinerja, laporan_progres,
  initiatives, persetujuan, tugas_lintas_divisi, chat, pengumuman, wiki, archives.

## Duplicates and dead entries found

| Finding                                                                                      | Kind                   | Notes                                                                                                                                                                             |
| -------------------------------------------------------------------------------------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Stickies and Quick links pages vs the Home widgets of the same name                          | duplicate              | The Home widget shows the same data. The page is where you manage it.                                                                                                             |
| Your work and Drafts                                                                         | related                | Both are "my work items". Drafts are unfinished work items.                                                                                                                       |
| Chat and Announcements                                                                       | related                | Announcements are a system channel of Chat and follow the Chat module.                                                                                                            |
| KPI and Progress report                                                                      | related                | Same module (`dashboards`) and the same audience. KPI already merged three menus into tabs.                                                                                       |
| Approvals and Requests                                                                       | related                | The Approvals page already lists incoming cross-department requests. Requests is where you file one.                                                                              |
| Department tab list                                                                          | code duplicate         | The tabs were defined twice, in `ce/.../use-navigation-items.ts` (header tabs) and in `workspace/sidebar/project-navigation.tsx` (accordion). They could drift apart.             |
| Cycles tab                                                                                   | dead                   | KEP-53 removed it (`PARADISE_REMOVED`), but both lists still carried the entry.                                                                                                   |
| God Mode switches for `analytics`, `dashboard_divisi`                                        | dead                   | These menus became KPI tabs in 2.10. The switches did nothing.                                                                                                                    |
| God Mode switches for `chat`, `pengumuman`                                                   | dead                   | They are top-group menus that always show, so pinning did nothing.                                                                                                                |
| God Mode switch for `departments`                                                            | dead                   | Only the module switch hides the list (comment in `use-navigation-preferences.ts`).                                                                                               |
| Visibility rules copied into four places                                                     | code duplicate         | Role access, module switch, Director-hidden menus and approver rights were checked separately in the sidebar item, Customize navigation and nav destinations.                     |
| Focus, Radio, Lobby, Display in the Plaza group vs the top bar buttons                       | duplicate              | This is Plaza-side. See the Plaza proposal below.                                                                                                                                 |
| Inbox vs the Home Inbox tile, Your work vs the My work tile, Favorites vs the Favorites tile | preview, kept          | Home tiles are summaries that link to the canonical page. They stay.                                                                                                              |
| Workspace Views vs the department Views tab                                                  | different scope, kept  | The workspace page lists views across departments (admins only). The tab lists one department's views.                                                                            |
| Archives vs department archives                                                              | different things, kept | `/projects/archives` lists archived departments. The department archive lists archived work items.                                                                                |
| Workspace Approvals vs department Approvals tab                                              | different scope, kept  | The workspace page aggregates every department a decider oversees and is hidden from staff. The department tab is open to members. Removing it would take access away from staff. |

## New tree (after)

```
Favorites                         (first, expanded)
Home                              tabs: Home · Stickies · Quick links
Your work                         tabs: Your work · Drafts            (own profile only)
Chat                              tabs: Chat · Announcements
Workspace  (expanded)
  Views          admin only
  KPI                             tabs: KPI · Progress report · Analytics* · Division dashboard*
  Initiatives    module off
  Approvals                       tabs: Approvals · Requests          (staff: "Requests", no tabs)
  Wiki
  Archives       admin only
Plaza  (expanded)
Departments
  <department>   Work items, Modules, Views, Pages, Intake, Approvals, Materials
```

A staff member now sees 6 top-level links (Home, Your work, Chat, KPI, Requests, Wiki), down from 11. An approver sees the same 6, with Approvals in place of Requests.

### How a merged entry works (menu groups)

`PARADISE_NAV_GROUPS` in `paradise-navigation.ts` lists the groups. The first key is the lead:

```
["home", "stickies", "quick_links"]
["your_work", "drafts"]
["chat", "pengumuman"]
["kinerja", "laporan_progres"]
["persetujuan", "tugas_lintas_divisi"]
```

- The sidebar shows one entry per group. It takes the label, icon, link and badge of the first
  member this person can open. A staff member's Approvals group therefore shows as "Requests",
  exactly as before, and a Director whose Your work is hidden still sees "Drafts".
- The entry is highlighted on any member's page.
- Every member page shows a tab strip (`NavGroupTabs`) once two or more members are visible. With
  one visible member there is no strip. KPI draws its own strip because it also has the
  Analytics and Division dashboard tabs.
- Visibility is unchanged and lives in one hook, `useNavItemVisibility`. It checks role access,
  the God Mode module switch, the Director-hidden menus and approver rights. A switched-off module
  hides its tab and, when no member is left, the whole entry.

### Per item

| Item                             | Action                                                | Reason                                                                                                                                                                                     |
| -------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Favorites                        | keep, first                                           | User decision. Defaults to expanded.                                                                                                                                                       |
| Home                             | keep, becomes a group                                 | Lead of Stickies and Quick links, which are Home widgets already.                                                                                                                          |
| Stickies                         | move into the Home tabs                               | Duplicates the Home widget. The URL `/stickies` is unchanged.                                                                                                                              |
| Quick links                      | move into the Home tabs                               | Duplicates the Home widget. The URL `/quick-links` is unchanged.                                                                                                                           |
| Your work                        | keep, becomes a group                                 |                                                                                                                                                                                            |
| Drafts                           | move into the Your work tabs                          | Drafts are your unfinished work items. The URL `/drafts` is unchanged.                                                                                                                     |
| Chat                             | keep, becomes a group                                 |                                                                                                                                                                                            |
| Announcements                    | move into the Chat tabs                               | A Chat channel under the Chat module. The URL `/pengumuman` is unchanged.                                                                                                                  |
| Views                            | keep                                                  | Admin only, different scope from the department tab.                                                                                                                                       |
| KPI                              | keep, gains a tab                                     |                                                                                                                                                                                            |
| Progress report                  | move into the KPI tabs, at `/kinerja/laporan-progres` | Same module and audience. `/laporan-progres` redirects there.                                                                                                                              |
| Approvals                        | keep, becomes a group                                 | Deciders only, as before.                                                                                                                                                                  |
| Requests                         | move into the Approvals tabs                          | For staff it stays a sidebar entry, because it is their only visible member.                                                                                                               |
| Initiatives                      | keep                                                  | Off by default.                                                                                                                                                                            |
| Wiki                             | keep                                                  |                                                                                                                                                                                            |
| Archives                         | keep                                                  | Admin only, hidden from Directors by default.                                                                                                                                              |
| Plaza group                      | keep, expanded by default                             | Merging Plaza areas belongs in the Plaza repo (proposal below).                                                                                                                            |
| Department tabs                  | keep. One shared list, Cycles entry deleted           | The accordion now uses the header tab hook, so the two lists cannot drift.                                                                                                                 |
| Customize navigation             | lists groups, not members                             | Personal: Your work. Workspace: Views, KPI, Initiatives, Approvals, Wiki, Archives. Personal has one row, so it lost its drag handle. A checkbox or reorder writes every key of the group. |
| God Mode > People navigation     | lists groups, inert keys hidden                       | Same groups as Customize navigation. The dead switches are no longer shown.                                                                                                                |
| Command palette                  | unchanged                                             | Search, not a menu. Every page keeps its own "Go to" command. Progress report follows the new URL.                                                                                         |
| Mobile bar, More, favorite menus | unchanged                                             | Destinations stay fine-grained, so stored bar and favorite keys (such as `drafts` or `pengumuman`) keep working.                                                                           |
| Home widgets and tiles           | unchanged                                             | They preview and link to the canonical page.                                                                                                                                               |

## Compatibility

- **Stored preferences.** No preference key was added, renamed or removed. The server mirrors
  (`NAV_PRIBADI`, `NAV_WORKSPACE`, `UserPreferenceKeys`, `_MODUL_BAWAAN`) are unchanged, so there
  is no migration. A group entry shows when any visible member's row is not unpinned, so a member
  who hid Drafts but kept Your work still sees the entry. Toggling a group writes `is_pinned` for
  every member key, and reordering writes the same `sort_order` to every member key.
- **Inert keys.** `PARADISE_NAV_INERT_PREFERENCE_KEYS` lists the keys that still have rows but no
  switch: `departments`, `stickies`, `quick_links`, `analytics`, `dashboard_divisi`, `chat`,
  `pengumuman`. Saved values for them are kept and ignored.
- **URLs.** Only Progress report moved. `/laporan-progres` redirects to `/kinerja/laporan-progres`.
  Every other page keeps its URL, so bookmarks and notification links resolve.
- **Access.** Nothing was widened. Tabs use the same visibility hook as the sidebar, and the pages
  keep their own guards (`ParadiseModuleGate`, the approver check, the KPI tab rule).
- **Local storage.** Old `is_*_menu_open` values are respected. Only the defaults changed, to open.

## Risks

- The tab strip on Home and Chat takes about 40px of height. Chat scrolls its own list, so the
  composer stays visible.
- Your work tabs show only on your own profile. Other people's profiles are unchanged.
- The Progress report page now uses the KPI breadcrumb instead of its own.
- An approver who used to open Requests from the sidebar now goes through Approvals > Requests.

## Follow-ups not done here

- **Department Approvals and Intake as one tab.** Both are "waiting for a decision" queues.
  Merging them touches the stored default tab (`useTabPreferences`), the Intake count badge and
  the header overflow logic, so it needs its own change.
- **God Mode "project limit" field.** The web ignores it since members lost the "limited
  departments" option. Remove the field or wire it back up.
- **Plaza areas.** See the proposal in the 2.39 menu report: Arena (XP, Leaderboard, Badges,
  Collection, Profile), Games (Daily games, SAP Lab), Focus, and Lobby (Lobby, Radio, Display).
