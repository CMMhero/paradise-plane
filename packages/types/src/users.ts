/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type { TUserPermissions } from "./enums";
import type { IIssueActivity, TIssuePriorities, TStateGroups } from ".";
import type { TLoginMediums } from "./instance";

/**
 * @description The start of the week for the user
 * @enum {number}
 */
export enum EStartOfTheWeek {
  SUNDAY = 0,
  MONDAY = 1,
  TUESDAY = 2,
  WEDNESDAY = 3,
  THURSDAY = 4,
  FRIDAY = 5,
  SATURDAY = 6,
}

export interface IUserLite {
  avatar_url: string;
  display_name: string;
  email?: string;
  first_name: string;
  id: string;
  is_bot: boolean;
  /** Akun dihapus dari God Mode: disaring dari daftar member, rujukan lamanya tampil "Deleted account". */
  is_deleted?: boolean;
  last_name: string;
  joining_date?: string;
}
export interface IUser extends IUserLite {
  // only for uploading the cover image
  cover_image_asset?: string | null;
  cover_image?: string | null;
  // only for rendering the cover image
  cover_image_url: string | null;
  date_joined: string;
  email: string;
  is_active: boolean;
  is_email_verified: boolean;
  is_password_autoset: boolean;
  is_tour_completed: boolean;
  mobile_number: string | null;
  last_workspace_id: string;
  user_timezone: string;
  username: string;
  last_login_medium: TLoginMediums;
  theme: IUserTheme;
  /** Paradise: sesi ini dibuka Super Admin lewat "Sign in as" (hanya-baca). */
  is_impersonated?: boolean;
}

export interface IUserAccount {
  provider_account_id: string;
  provider: string;
  created_at: Date;
  updated_at: Date;
}

export type TUserProfile = {
  id: string | undefined;
  user: string | undefined;
  role: string | undefined;
  /** Paradise: jabatan di kartu profil anggota. */
  job_title?: string;
  /** Paradise: ekstensi telepon kantor (angka, spasi, + ( ) - # *). */
  phone_extension?: string;
  last_workspace_id: string | undefined;
  theme: {
    theme: string | undefined;
    primary: string | undefined;
    background: string | undefined;
    darkPalette: boolean | undefined;
    /** Paradise (KEP-64), lihat IUserTheme. */
    gerak?: TTampilanGerak;
    font?: TTampilanFont;
    skema?: TTampilanSkema;
    /** Paradise: volume suara pemberitahuan 0..100 dan bisu. */
    volume_suara?: number;
    suara_bisu?: boolean;
    urutan_aktivitas?: "asc" | "desc";
  };
  onboarding_step: TOnboardingSteps;
  is_onboarded: boolean;
  is_tour_completed: boolean;
  use_case: string | undefined;
  billing_address_country: string | undefined;
  billing_address: string | undefined;
  has_billing_address: boolean;
  has_marketing_email_consent: boolean;
  language: string;
  created_at: Date | string;
  updated_at: Date | string;
  start_of_the_week: EStartOfTheWeek;
};

export interface IInstanceAdminStatus {
  is_instance_admin: boolean;
}

export interface IUserSettings {
  id: string | undefined;
  email: string | undefined;
  workspace: {
    last_workspace_id: string | undefined;
    last_workspace_slug: string | undefined;
    last_workspace_name: string | undefined;
    last_workspace_logo: string | undefined;
    fallback_workspace_id: string | undefined;
    fallback_workspace_slug: string | undefined;
    invites: number | undefined;
  };
}

export interface IUserTheme {
  theme: string | undefined; // 'light', 'dark', 'custom', etc.
  primary?: string | undefined;
  background?: string | undefined;
  darkPalette?: boolean | undefined;
  /** Paradise (KEP-64): preferensi tampilan. Kosong = bawaan pabrik. */
  gerak?: TTampilanGerak;
  font?: TTampilanFont;
  skema?: TTampilanSkema;
  /** Paradise: volume suara pemberitahuan 0..100 (kosong = 80) dan bisu (kosong = tidak). */
  volume_suara?: number;
  suara_bisu?: boolean;
  /** Paradise: urutan linimasa aktivitas work item. Kosong = "desc" (terbaru di atas). */
  urutan_aktivitas?: "asc" | "desc";
}

/** Font antarmuka. "jakarta" = Plus Jakarta Sans (bawaan). */
export type TTampilanFont =
  | "jakarta"
  | "inter"
  | "geist"
  | "figtree"
  | "bricolage"
  | "archivo"
  | "sora"
  | "shantell"
  | "jetbrains"
  | "serif"
  | "sistem";
/** Skema warna latar + aksen kedua. Merah merek tidak ikut berubah. */
export type TTampilanSkema = "bara" | "senja" | "sumi" | "hutan" | "netral";
/** "kurangi" memangkas transisi jadi hampir seketika. */
export type TTampilanGerak = "halus" | "kurangi";

export interface IUserMemberLite extends IUserLite {
  email?: string;
}

export interface IUserActivity {
  created_date: string;
  activity_count: number;
}

export interface IUserPriorityDistribution {
  priority: TIssuePriorities;
  priority_count: number;
}

export interface IUserStateDistribution {
  state_group: TStateGroups;
  state_count: number;
}

export interface IUserActivityResponse {
  count: number;
  extra_stats: null;
  next_cursor: string;
  next_page_results: boolean;
  prev_cursor: string;
  prev_page_results: boolean;
  results: IIssueActivity[];
  total_pages: number;
  total_results: number;
}

export type UserAuth = {
  isMember: boolean;
  isOwner: boolean;
  isGuest: boolean;
};

export type TOnboardingSteps = {
  profile_complete: boolean;
  workspace_create: boolean;
  workspace_invite: boolean;
  workspace_join: boolean;
};

export interface IUserProfileData {
  assigned_issues: number;
  completed_issues: number;
  created_issues: number;
  pending_issues: number;
  priority_distribution: IUserPriorityDistribution[];
  state_distribution: IUserStateDistribution[];
  created_state_distribution?: IUserStateDistribution[] | null;
  subscribed_issues: number;
}

export interface IUserProfileProjectSegregation {
  project_data: {
    assigned_issues: number;
    completed_issues: number;
    created_issues: number;
    id: string;
    pending_issues: number;
  }[];
  user_data: Pick<IUser, "avatar_url" | "cover_image_url" | "display_name" | "first_name" | "last_name"> & {
    date_joined: Date;
    user_timezone: string;
  };
}

export interface IUserProjectsRole {
  [projectId: string]: TUserPermissions;
}

/** Kustomisasi Paradise: saklar EMAIL per jenis kabar. Cermin `SAKLAR_EMAIL` di
 * apps/api/plane/utils/preferensi_email.py. */
export type TNotificationEmailKey =
  | "property_change"
  | "state_change"
  | "comment"
  | "mention"
  | "issue_completed"
  | "approval"
  | "daily_digest"
  | "daily_digest_sore"
  | "deadline_reminder"
  | "assigned"
  | "chat"
  | "pengumuman";

/** Saklar INBOX di dalam aplikasi per jenis kabar (`SAKLAR_INBOX`). */
export type TNotificationInboxKey =
  | "inbox_assigned"
  | "inbox_mention"
  | "inbox_comment"
  | "inbox_approval"
  | "inbox_deadline"
  | "inbox_issue_completed"
  | "inbox_state_change"
  | "inbox_property_change"
  | "inbox_chat";

/** Bagian isi ringkasan harian (`SAKLAR_RINGKASAN`). */
export type TNotificationDigestKey =
  | "digest_terlambat"
  | "digest_hari_ini"
  | "digest_depan"
  | "digest_diberikan"
  | "digest_tim";

export type TNotificationPreferenceKey = TNotificationEmailKey | TNotificationInboxKey | TNotificationDigestKey;

/** Semua saklar satu baris preferensi notifikasi (`SAKLAR_NOTIFIKASI`). */
export type TNotificationPreferences = Record<TNotificationPreferenceKey, boolean>;

export interface IUserEmailNotificationSettings extends TNotificationPreferences {
  /** Hidup = saklar mengikuti bawaan jabatan (staf, leader, direktur), bukan pilihan tersimpan. */
  ikut_bawaan_jabatan: boolean;
  /** Saklar yang dipaksa mati kebijakan direktur di God Mode. Kosong untuk selain direktur. */
  dikunci?: TNotificationPreferenceKey[];
  /** Saklar yang dikunci admin: saklar instance mati, atau batas kebijakan direktur. */
  locked_by_admin?: Partial<Record<TNotificationPreferenceKey, "instance_switch_off" | "director_cap">>;
}

export type TProfileViews = "assigned" | "created" | "subscribed";

export type TPublicMember = {
  id: string;
  member: string;
  member__display_name: string;
  member__avatar: string;
};

// export interface ICurrentUser {
//   id: readonly string;
//   avatar: string;
//   first_name: string;
//   last_name: string;
//   username: string;
//   email: string;
//   mobile_number: string;
//   is_email_verified: boolean;
//   is_tour_completed: boolean;
//   onboarding_step: TOnboardingSteps;
//   is_onboarded: boolean;
//   role: string;
// }

// export interface ICustomTheme {
//   background: string;
//   text: string;
//   primary: string;
//   sidebarBackground: string;
//   sidebarText: string;
//   darkPalette: boolean;
//   palette: string;
//   theme: string;
// }

// export interface ICurrentUserSettings {
//   theme: ICustomTheme;
// }
