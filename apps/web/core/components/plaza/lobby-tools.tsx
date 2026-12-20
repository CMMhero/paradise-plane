/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: alat kerja Space di lobby Plaza
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * `hostLobbyTools` untuk PlazaApp: papan widget di ruang lobby (work item
 * saya, pengumuman, stickies, tautan cepat) dan panel kerja lobby (buat work
 * item dengan formulir Space yang lengkap, perpustakaan wiki, tautan cepat,
 * work item departemen). Semuanya dibaca di peramban
 * orangnya dengan sesi Space-nya sendiri lewat layanan Space yang sudah ada;
 * Plaza tidak menyimpan dan tidak meneruskan satu pun ke orang lain. Hak akses
 * tetap diputuskan API Space. Bagian murni (pemetaan) ada di lobby-tools-map.ts.
 */

import { useMemo } from "react";
import { useTranslation } from "@plane/i18n";
import { stringToEmoji } from "@plane/propel/emoji-icon-picker";
import type { TBaseIssue, TIssue } from "@plane/types";
import type { HostLobbyTools, HostWorkItem } from "@plaza/ui";
// hooks
import { useMember } from "@/hooks/store/use-member";
import { useProject } from "@/hooks/store/use-project";
import { useProjectState } from "@/hooks/store/use-project-state";
import { useUser } from "@/hooks/store/user";
import { useParadiseModules } from "@/hooks/use-paradise-module";
import { teksTanpaMarkdown } from "@/lib/markdown/pesan";
// services
import { ChatService } from "@/services/chat.service";
import { IssueService } from "@/services/issue/issue.service";
import { memberProfileService } from "@/services/member-profile.service";
import { OrganisasiService } from "@/services/organisasi.service";
import { StickyService } from "@/services/sticky.service";
import { UserService } from "@/services/user.service";
import { WikiService } from "@/services/wiki.service";
import { WorkspaceService } from "@/services/workspace.service";
// local
import {
  departemenPerProject,
  folderWikiLobby,
  halamanTerakhirLobby,
  isiFolderWikiLobby,
  isuLobby,
  lingkupDepartemen,
  pengumumanLobby,
  pesanGalatApi,
  stickyLobby,
  tautanLobby,
  wikiCariLobby,
} from "./lobby-tools-map";
import { LobbyCreateWorkItem, LobbyWikiReader } from "./lobby-work-panels";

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

/** `results` dari respons daftar isu Space (tidak dikelompokkan), atau kosong. */
const daftarIsu = (respons: { results?: unknown } | null | undefined): TBaseIssue[] =>
  Array.isArray(respons?.results) ? (respons.results as TBaseIssue[]) : [];

/**
 * Dipanggil dari komponen `observer` (halaman Plaza). Mengembalikan
 * `undefined` sampai pengguna Space dimuat. Bagian yang modulnya dimatikan di
 * God Mode ditinggalkan, dan lobby menyembunyikan bagian itu.
 */
export function usePlazaLobbyTools(slug: string): HostLobbyTools | undefined {
  const { t } = useTranslation();
  const { isModuleEnabled } = useParadiseModules();
  const { data: currentUser } = useUser();
  const projectStore = useProject();
  const stateStore = useProjectState();
  const memberStore = useMember();
  const userId = currentUser?.id;

  const chat = isModuleEnabled("chat");
  const stickies = isModuleEnabled("stickies");
  const quickLinks = isModuleEnabled("quick_links");
  const wiki = isModuleEnabled("wiki");
  const pages = isModuleEnabled("pages");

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

    const tools: HostLobbyTools = {
      account: userId,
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
        ...(chat ? { announcements: `/${slug}/pengumuman` } : {}),
        ...(stickies ? { stickies: `/${slug}/stickies` } : {}),
        ...(quickLinks ? { quickLinks: `/${slug}/quick-links` } : {}),
        ...(wiki ? { wiki: `/${slug}/wiki` } : {}),
      },
    };

    if (chat)
      tools.announcements = async () => {
        const ruang = (await chatService.getPercakapan(slug)).find((r) => r.kunci_sistem === "pengumuman");
        if (!ruang) return [];
        // `tandai = false`: membaca dari lobby tidak menandai kanal sudah dibaca.
        const pesan = await chatService.getPesanRuang(slug, ruang.id, false);
        return pengumumanLobby(pesan, { href: `/${slug}/pengumuman`, nama: namaAnggota, teks: teksTanpaMarkdown });
      };
    if (stickies)
      tools.stickies = async () => (await stickyService.getStickies(slug, "12:0:0")).results.map(stickyLobby);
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

    return tools;
  }, [slug, userId, chat, stickies, quickLinks, wiki, pages, t, projectStore, stateStore, memberStore]);
}
