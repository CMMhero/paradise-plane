/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: alat kerja Space di lobby Plaza
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * `hostLobbyTools` untuk PlazaApp: papan widget di ruang lobby (work item
 * saya, pengumuman, stickies, tautan cepat) dan panel kerja lobby (papan Work
 * dengan detail work item Space yang lengkap, buat work item dengan formulir
 * Space yang lengkap, perpustakaan wiki, tautan cepat, work item departemen, inbox notifikasi,
 * telepon meja yang menelepon lewat panggilan Obrolan, lihat lobby-phone.ts, dan
 * blok sticky di meja yang membuka stickies Space sendiri, lihat lobby-stickies.tsx).
 * Semuanya dibaca di peramban orangnya dengan sesi Space-nya sendiri lewat
 * layanan Space yang sudah ada;
 * Plaza tidak menyimpan dan tidak meneruskan satu pun ke orang lain. Hak akses
 * tetap diputuskan API Space. Bagian murni (pemetaan) ada di lobby-tools-map.ts.
 */

import type { ComponentType } from "react";
import { useEffect, useMemo, useRef } from "react";
import { EUserPermissions, EUserPermissionsLevel } from "@plane/constants";
import { useTranslation } from "@plane/i18n";
import { stringToEmoji } from "@plane/propel/emoji-icon-picker";
import { EIssuesStoreType } from "@plane/types";
import type { TBaseIssue, TIssue } from "@plane/types";
import { getFileURL, sortStates } from "@plane/utils";
import type { HostBoardItem, HostLobbyTools, HostWorkItem } from "@plaza/ui";
// hooks
import { useIssues } from "@/hooks/store/use-issues";
import { useMember } from "@/hooks/store/use-member";
import { useProject } from "@/hooks/store/use-project";
import { useProjectState } from "@/hooks/store/use-project-state";
import { useUser, useUserPermissions } from "@/hooks/store/user";
import { usePenilaiUbahTugas } from "@/hooks/use-aturan-tugas";
import { useAturan } from "@/hooks/use-aturan";
import { useParadiseModules } from "@/hooks/use-paradise-module";
import { teksTanpaMarkdown } from "@/lib/markdown/pesan";
// services
import { ChangelogService } from "@/services/changelog.service";
import { ChatService } from "@/services/chat.service";
import { IssueService } from "@/services/issue/issue.service";
import { memberProfileService } from "@/services/member-profile.service";
import { OrganisasiService } from "@/services/organisasi.service";
import { StickyService } from "@/services/sticky.service";
import { UserService } from "@/services/user.service";
import workspaceNotificationService from "@/services/workspace-notification.service";
import { WikiService } from "@/services/wiki.service";
import { WorkspaceService } from "@/services/workspace.service";
// local
import {
  departemenPerProject,
  folderWikiLobby,
  halamanTerakhirLobby,
  isiFolderWikiLobby,
  isuLobby,
  hitunganInboxLobby,
  isuPapanLobby,
  kabarLobby,
  lingkupDepartemen,
  pengumumanLobby,
  paramInboxLobby,
  pesanGalatApi,
  rilisLobby,
  stateLobby,
  stickyLobby,
  tautanLobby,
  wikiCariLobby,
} from "./lobby-tools-map";
import type { TLobbyDestination } from "./lobby-destinations";
import { LobbyPage, type TLobbyPageProps } from "./lobby-page";
import { useLobbyScreen } from "./lobby-screen";
import { useLobbyDestinations } from "./use-lobby-destinations";
import { usePlazaLobbyPhone } from "./lobby-phone";
import { LobbyStickyNotes } from "./lobby-stickies";
import { LobbyCreateWorkItem, LobbyWikiReader, LobbyWorkItemDetail } from "./lobby-work-panels";

const changelogService = new ChangelogService();
const chatService = new ChatService();
const issueService = new IssueService();
const organisasiService = new OrganisasiService();
const stickyService = new StickyService();
const userService = new UserService();
const wikiService = new WikiService();
const workspaceService = new WorkspaceService();

const STATE_TERBUKA = "backlog,unstarted,started";
const BATAS_SAYA = 30;
const BATAS_DEPARTEMEN = 40;
const BATAS_PAPAN = 100;

/** `results` dari respons daftar isu Space (tidak dikelompokkan), atau kosong. */
const daftarIsu = (respons: { results?: unknown } | null | undefined): TBaseIssue[] =>
  Array.isArray(respons?.results) ? (respons.results as TBaseIssue[]) : [];

/** `destinations` dan `HostPage` baru ada di tipe Plaza setelah salinan vendored disinkronkan berikutnya. */
type TLobbyTools = HostLobbyTools & {
  destinations: readonly TLobbyDestination[];
  HostPage: ComponentType<TLobbyPageProps>;
};

/**
 * Dipanggil dari komponen `observer` (halaman Plaza). Mengembalikan
 * `undefined` sampai pengguna Space dimuat. Bagian yang modulnya dimatikan di
 * God Mode ditinggalkan, dan lobby menyembunyikan bagian itu.
 */
export function usePlazaLobbyTools(slug: string): TLobbyTools | undefined {
  const { t } = useTranslation();
  const { isModuleEnabled } = useParadiseModules();
  const { data: currentUser } = useUser();
  const projectStore = useProject();
  const stateStore = useProjectState();
  const memberStore = useMember();
  const { issues: issueProject } = useIssues(EIssuesStoreType.PROJECT);
  const userId = currentUser?.id;

  // Hak ubah per kartu papan Work, dinilai saat papan dimuat. Lewat ref supaya `tools` tidak dibuat
  // ulang tiap render: penilainya fungsi baru setiap kali. Tanpa project, penilai Space hanya
  // membuka pembuat, assignee, dan Super Admin (atasan menyunting dari detail, yang menilai penuh);
  // tamu project tidak pernah. Server tetap penegaknya.
  const penilaiUbah = usePenilaiUbahTugas(slug, undefined);
  const { allowPermissions } = useUserPermissions();
  const bolehUbahRef = useRef<(isu: TBaseIssue | TIssue) => boolean>(() => false);
  useEffect(() => {
    bolehUbahRef.current = (isu) =>
      penilaiUbah(isu) &&
      allowPermissions(
        [EUserPermissions.ADMIN, EUserPermissions.MEMBER],
        EUserPermissionsLevel.PROJECT,
        slug,
        isu.project_id ?? undefined
      );
  });

  const chat = isModuleEnabled("chat");
  const stickies = isModuleEnabled("stickies");
  const quickLinks = isModuleEnabled("quick_links");
  const wiki = isModuleEnabled("wiki");
  const pages = isModuleEnabled("pages");
  // Catatan rilis: sama dengan widget Changelog di Home, jumlah rilis 0 (God Mode) mematikannya.
  const catatanRilis = useAturan().get("CHANGELOG_RELEASES_SHOWN") > 0;
  // Screen (peramban mini lobby) dan file share NAS: lobby-screen.ts.
  const { layar, aplikasi } = useLobbyScreen(slug, userId, { chat, wiki, stickies });
  // Daftar "Go to" di komputer dan layar dekat lift: menu Space sendiri (lobby-destinations.ts).
  const destinations = useLobbyDestinations(slug, aplikasi);
  // Telepon meja: panggilan Obrolan Space (lobby-phone.ts). Objeknya stabil.
  const phone = usePlazaLobbyPhone(slug);

  return useMemo(() => {
    if (!slug || !userId) return undefined;

    // State workspace dimuat sekali per halaman, supaya chip state punya nama.
    let states: Promise<unknown> | null = null;
    const pastikanState = () => (states ??= stateStore.fetchWorkspaceStates(slug).catch(() => undefined));
    let struktur: ReturnType<typeof organisasiService.getStruktur> | null = null;
    const ambilStruktur = () =>
      (struktur ??= organisasiService.getStruktur(slug).catch(() => ({ aktif: false, divisi: [] })));

    // Pohon Wiki dimuat sekali per halaman; daftar folder dan isi folder sama-sama memakainya.
    let pohon: ReturnType<typeof wikiService.fetchTree> | null = null;
    // Gagal sekali tidak membuat gagal selamanya: percobaan berikutnya memuat ulang.
    const ambilPohon = () =>
      (pohon ??= wikiService.fetchTree(slug).catch((galat: unknown) => {
        pohon = null;
        throw galat;
      }));

    const keLobby = (isu: TBaseIssue | TIssue): HostWorkItem => {
      const project = projectStore.getProjectById(isu.project_id);
      return isuLobby(isu, {
        slug,
        identifier: projectStore.getProjectIdentifierById(isu.project_id) || null,
        projectName: project?.name ?? null,
        state: stateStore.getStateById(isu.state_id),
      });
    };
    const namaAnggota = (id: string) =>
      memberStore.workspace.getWorkspaceMemberDetails(id)?.member?.display_name ??
      memberStore.getUserDetails(id)?.display_name ??
      null;
    const kePapan = (isu: TBaseIssue | TIssue): HostBoardItem => {
      const project = projectStore.getProjectById(isu.project_id);
      return isuPapanLobby(isu, {
        slug,
        identifier: projectStore.getProjectIdentifierById(isu.project_id) || null,
        projectName: project?.name ?? null,
        state: stateStore.getStateById(isu.state_id),
        nama: namaAnggota,
        bolehUbah: bolehUbahRef.current(isu),
      });
    };

    const tools: HostLobbyTools = {
      account: userId,
      hostName: "Space",
      myWork: async () => {
        const [respons] = await Promise.all([
          userService.getUserProfileIssues(slug, userId, {
            assignees: userId,
            state_group: STATE_TERBUKA,
            sub_issue: true,
            order_by: "-updated_at",
            cursor: `${BATAS_SAYA}:0:0`,
            per_page: String(BATAS_SAYA),
          }),
          pastikanState(),
        ]);
        return daftarIsu(respons).map(keLobby);
      },
      departmentWork: async () => {
        const [profil, strukturOrg] = await Promise.all([
          memberProfileService.fetchProfile(slug, userId),
          ambilStruktur(),
          pastikanState(),
        ]);
        const lingkup = lingkupDepartemen(profil.penempatan ?? [], strukturOrg);
        if (!lingkup) return { department: null, items: [] };
        if (lingkup.projectIds.length === 0) return { department: lingkup.label, items: [] };
        const respons = await workspaceService.getViewIssues(slug, {
          project: lingkup.projectIds.join(","),
          state_group: STATE_TERBUKA,
          sub_issue: true,
          order_by: "-updated_at",
          cursor: `${BATAS_DEPARTEMEN}:0:0`,
          per_page: String(BATAS_DEPARTEMEN),
        });
        return { department: lingkup.label, items: daftarIsu(respons).map(keLobby) };
      },
      // Papan Work: work item saya (atau satu project), terbuka saja kecuali "Show done".
      boardItems: async ({ projectId, mine, closed }) => {
        const [respons] = await Promise.all([
          workspaceService.getViewIssues(slug, {
            ...(projectId ? { project: projectId } : {}),
            ...(mine ? { assignees: userId } : {}),
            ...(closed ? {} : { state_group: STATE_TERBUKA }),
            sub_issue: true,
            order_by: "-updated_at",
            cursor: `${BATAS_PAPAN}:0:0`,
            per_page: String(BATAS_PAPAN),
          }),
          pastikanState(),
        ]);
        return daftarIsu(respons).map(kePapan);
      },
      workStates: async (projectId) =>
        stateLobby(sortStates(await stateStore.fetchProjectStates(slug, projectId)) ?? []),
      // Lewat store isu project, jadi aturan persetujuan (KEP-55) dan store detail ikut; jawaban
      // diambil ulang dari server supaya state yang ditahan untuk persetujuan terlihat apa adanya.
      updateWorkItem: async (item, { stateId, priority }) => {
        try {
          await issueProject.updateIssue(slug, item.projectId, item.id, {
            ...(stateId ? { state_id: stateId } : {}),
            ...(priority ? { priority } : {}),
          });
          const [isu] = await Promise.all([issueService.retrieve(slug, item.projectId, item.id), pastikanState()]);
          return kePapan(isu);
        } catch (galat) {
          throw new Error(pesanGalatApi(galat) ?? t("plaza.lobby_tools.update_failed"), { cause: galat });
        }
      },
      WorkItemDetail: LobbyWorkItemDetail,
      // Inbox: notifikasi Space orangnya sendiri lewat layanan yang sama dengan halaman Notifikasi.
      // Daftar tidak menandai apa pun dibaca; menandai/arsip/tunda memakai endpoint Space yang sama.
      inbox: async (filter) => {
        const respons = await workspaceNotificationService.fetchNotifications(slug, paramInboxLobby(filter));
        return (respons?.results ?? []).flatMap((kabar) => {
          const baris = kabarLobby(kabar, {
            slug,
            namaProject: (id) => projectStore.getProjectById(id)?.name ?? null,
            avatar: (path) => getFileURL(path) || null,
          });
          return baris ? [baris] : [];
        });
      },
      inboxCount: async () =>
        hitunganInboxLobby(await workspaceNotificationService.fetchUnreadNotificationsCount(slug)),
      markInboxRead: async (ids, dibaca) => {
        try {
          await Promise.all(
            ids.map((id) =>
              dibaca
                ? workspaceNotificationService.markNotificationAsRead(slug, id)
                : workspaceNotificationService.markNotificationAsUnread(slug, id)
            )
          );
        } catch (galat) {
          throw new Error(pesanGalatApi(galat) ?? t("plaza.lobby_tools.update_failed"), { cause: galat });
        }
      },
      markAllInboxRead: async () => {
        try {
          await workspaceNotificationService.markAllNotificationsAsRead(slug, { snoozed: false, archived: false });
        } catch (galat) {
          throw new Error(pesanGalatApi(galat) ?? t("plaza.lobby_tools.update_failed"), { cause: galat });
        }
      },
      archiveInboxItem: async (id) => {
        try {
          await workspaceNotificationService.markNotificationAsArchived(slug, id);
        } catch (galat) {
          throw new Error(pesanGalatApi(galat) ?? t("plaza.lobby_tools.update_failed"), { cause: galat });
        }
      },
      snoozeInboxItem: async (id, sampai) => {
        try {
          await workspaceNotificationService.updateNotificationById(slug, id, { snoozed_till: sampai });
        } catch (galat) {
          throw new Error(pesanGalatApi(galat) ?? t("plaza.lobby_tools.update_failed"), { cause: galat });
        }
      },
      projects: async () => {
        const perProject = departemenPerProject(await ambilStruktur());
        return projectStore.joinedProjectIds.flatMap((id) => {
          const project = projectStore.getProjectById(id);
          if (!project) return [];
          return [{ id, name: project.name, identifier: project.identifier, department: perProject.get(id) ?? null }];
        });
      },
      members: async (projectId) => {
        await memberStore.project.fetchProjectMembers(slug, projectId);
        return (memberStore.project.getProjectMemberIds(projectId, false) ?? []).flatMap((id) => {
          const nama = memberStore.getUserDetails(id)?.display_name;
          return nama ? [{ id, name: nama }] : [];
        });
      },
      createWorkItem: async ({ projectId, title, priority, assigneeId }) => {
        try {
          const isu = await issueService.createIssue(slug, projectId, {
            name: title,
            priority,
            assignee_ids: assigneeId ? [assigneeId] : [],
          });
          await pastikanState();
          return keLobby(isu);
        } catch (galat) {
          throw new Error(pesanGalatApi(galat) ?? t("plaza.lobby_tools.create_failed"), { cause: galat });
        }
      },
      // Formulir buat work item Space yang lengkap di panel New work item; formulir ringkas Plaza
      // (projects/members/createWorkItem di atas) tinggal sebagai cadangan.
      CreateWorkItem: LobbyCreateWorkItem,
      links: {
        myWork: `/${slug}/profile/${userId}/assigned/`,
        board: `/${slug}/workspace-views/assigned`,
        inbox: `/${slug}/notifications/`,
        // Catatan rilis hidup sebagai widget di Home.
        ...(catatanRilis ? { changelog: `/${slug}` } : {}),
        ...(chat ? { announcements: `/${slug}/pengumuman` } : {}),
        ...(stickies ? { stickies: `/${slug}/stickies` } : {}),
        ...(quickLinks ? { quickLinks: `/${slug}/quick-links` } : {}),
        ...(wiki ? { wiki: `/${slug}/wiki` } : {}),
      },
    };

    if (catatanRilis)
      tools.changelog = async (batas) => rilisLobby(await changelogService.getCatatanRilis(slug, batas));
    if (chat)
      tools.announcements = async () => {
        const ruang = (await chatService.getPercakapan(slug)).find((r) => r.kunci_sistem === "pengumuman");
        if (!ruang) return [];
        // `tandai = false`: membaca dari lobby tidak menandai kanal sudah dibaca.
        const pesan = await chatService.getPesanRuang(slug, ruang.id, false);
        return pengumumanLobby(pesan, { href: `/${slug}/pengumuman`, nama: namaAnggota, teks: teksTanpaMarkdown });
      };
    if (stickies) {
      tools.stickies = async () => (await stickyService.getStickies(slug, "12:0:0")).results.map(stickyLobby);
      // Blok sticky di meja lobby: widget stickies Space yang lengkap (lobby-stickies.tsx).
      tools.StickyNotes = LobbyStickyNotes;
    }
    if (quickLinks) tools.quickLinks = async () => (await workspaceService.fetchWorkspaceLinks(slug)).map(tautanLobby);
    if (wiki) {
      tools.searchWiki = async (kueri) => {
        if (kueri) return wikiCariLobby(await wikiService.search(slug, kueri), slug);
        if (!pages) return [];
        return halamanTerakhirLobby(
          await workspaceService.fetchWorkspaceRecents(slug, "page"),
          slug,
          t("plaza.lobby_tools.untitled")
        );
      };
      tools.wikiFolders = async () => folderWikiLobby((await ambilPohon()).folders, stringToEmoji);
      tools.wikiFolder = async (folderId) => {
        const { folders } = await ambilPohon();
        const folder = folders.find((f) => f.id === folderId);
        const [materi, halaman] = await Promise.all([
          wikiService.fetchMaterials(slug, folderId),
          folder?.departemen_id ? wikiService.fetchDepartmentPages(slug, folderId) : null,
        ]);
        return isiFolderWikiLobby(
          { folderId, pohon: folders, materi: materi.materials, halaman: halaman?.pages ?? [] },
          slug
        );
      };
      tools.WikiReader = LobbyWikiReader;
    }

    if (phone) tools.phone = phone;

    return { ...tools, ...layar, destinations, HostPage: LobbyPage };
  }, [
    slug,
    userId,
    chat,
    stickies,
    quickLinks,
    wiki,
    pages,
    catatanRilis,
    t,
    projectStore,
    stateStore,
    memberStore,
    issueProject,
    layar,
    destinations,
    phone,
  ]);
}
