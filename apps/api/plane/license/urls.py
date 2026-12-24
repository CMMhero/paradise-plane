# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

from django.urls import path

from plane.license.api.views import (
    EmailCredentialCheckEndpoint,
    InstanceAdminEndpoint,
    InstanceAdminSignInEndpoint,
    InstanceAdminSignUpEndpoint,
    InstanceConfigurationEndpoint,
    DisableEmailFeatureEndpoint,
    InstanceEndpoint,
    SignUpScreenVisitedEndpoint,
    InstanceAdminUserMeEndpoint,
    InstanceAdminSignOutEndpoint,
    InstanceAdminUserSessionEndpoint,
    InstanceWorkSpaceAvailabilityCheckEndpoint,
    InstanceWorkSpaceEndpoint,
    InstanceAuditLogEndpoint,
    InstanceTrashEndpoint,
    InstanceMemberEndpoint,
    InstanceActivityEndpoint,
    InstanceLoginHistoryEndpoint,
    InstanceMemberSessionEndpoint,
)
from plane.license.api.views.member import InstanceMemberPreferenceEndpoint
from plane.license.api.views.masuk_sebagai import InstanceMemberImpersonateEndpoint
from plane.license.api.views.masuk_admin import (
    GodModeCodeSignInEndpoint,
    GodModePasskeyBeginEndpoint,
    GodModePasskeyFinishEndpoint,
    GodModeSignInOptionsEndpoint,
    GodModeSpaceSessionEndpoint,
)
from plane.license.api.views.preferensi_admin import InstanceAdminPreferencesEndpoint
from plane.license.api.views.metode_masuk import (
    InstanceMemberSignInMethodsEndpoint,
    InstanceMemberSignInUnlockEndpoint,
)
from plane.license.api.views.member_profile import InstanceMemberProfileEndpoint
from plane.license.api.views.bawaan_member import (
    InstanceMemberDefaultsApplyEndpoint,
    InstanceDefaultPasswordEndpoint,
    InstanceMemberDefaultsEndpoint,
    InstanceProjectDefaultsEndpoint,
)
from plane.license.api.views.hierarki import InstanceHierarkiEndpoint
from plane.license.api.views.setelan import InstanceSettingsEndpoint
from plane.license.api.views.aturan import InstanceRulesEndpoint, InstanceRulesResetEndpoint
from plane.license.api.views.email_preview import InstanceEmailPreviewEndpoint, InstanceEmailPreviewSendEndpoint
from plane.license.api.views.divisi import InstanceDivisiAnggotaEndpoint
from plane.license.api.views.kata_pipa import InstancePlazaKataPipaAnswersEndpoint
from plane.license.api.views.plaza_catalog import InstancePlazaCatalogEndpoint, InstancePlazaStudioEndpoint
from plane.license.api.views.plaza_packs import (
    InstancePlazaDailyPackEndpoint,
    InstancePlazaPackGiftPreviewEndpoint,
    InstancePlazaPackGiftsEndpoint,
    InstancePlazaPackOptionsEndpoint,
)
from plane.license.api.views.aplikasi import (
    InstanceAppAccessEndpoint,
    InstanceAppAccessImportEndpoint,
    InstanceAppRolesEndpoint,
    InstanceAppSecretEndpoint,
    InstanceAppsEndpoint,
)
from plane.license.api.views.organisasi import (
    InstanceCabangEndpoint,
    InstanceDepartemenDariProjectEndpoint,
    InstanceDepartemenEndpoint,
    InstanceDivisiEndpoint,
    InstanceOrganisasiEndpoint,
)

urlpatterns = [
    path("", InstanceEndpoint.as_view(), name="instance"),
    path("admins/", InstanceAdminEndpoint.as_view(), name="instance-admins"),
    path("admins/me/", InstanceAdminUserMeEndpoint.as_view(), name="instance-admins"),
    # Paradise: the Space display preferences, read and written through the admin session.
    path("admins/me/preferences/", InstanceAdminPreferencesEndpoint.as_view(), name="instance-admin-preferences"),
    # Paradise: God Mode signs in with the Space methods (paradise/MASUK.md, "God Mode sign-in").
    path("admins/sign-in/options/", GodModeSignInOptionsEndpoint.as_view(), name="god-mode-sign-in-options"),
    path("admins/sign-in/space-session/", GodModeSpaceSessionEndpoint.as_view(), name="god-mode-space-session"),
    path("admins/sign-in/passkey/begin/", GodModePasskeyBeginEndpoint.as_view(), name="god-mode-passkey-begin"),
    path("admins/sign-in/passkey/finish/", GodModePasskeyFinishEndpoint.as_view(), name="god-mode-passkey-finish"),
    path("admins/sign-in/code/", GodModeCodeSignInEndpoint.as_view(), name="god-mode-code-sign-in"),
    path(
        "admins/session/",
        InstanceAdminUserSessionEndpoint.as_view(),
        name="instance-admin-session",
    ),
    path(
        "admins/sign-out/",
        InstanceAdminSignOutEndpoint.as_view(),
        name="instance-admins",
    ),
    path("admins/<uuid:pk>/", InstanceAdminEndpoint.as_view(), name="instance-admins"),
    path(
        "configurations/",
        InstanceConfigurationEndpoint.as_view(),
        name="instance-configuration",
    ),
    # Paradise (KEP-83): registri setelan God Mode. Kunci sensitif HANYA lewat sini.
    path("settings/", InstanceSettingsEndpoint.as_view(), name="instance-settings"),
    # Registri aturan (plane/utils/aturan). Aturan berisiko tinggi HANYA lewat sini.
    path("rules/", InstanceRulesEndpoint.as_view(), name="instance-rules"),
    path("rules/reset/", InstanceRulesResetEndpoint.as_view(), name="instance-rules-reset"),
    # Paradise: jawaban Kata Pipa, hanya di God Mode (Plaza dipanggil dari server).
    path(
        "plaza/kata-pipa-answers/",
        InstancePlazaKataPipaAnswersEndpoint.as_view(),
        name="instance-plaza-kata-pipa-answers",
    ),
    # Paradise: paket kartu Plaza (harian gratis + hadiah), hanya di God Mode.
    path("plaza/packs/daily/", InstancePlazaDailyPackEndpoint.as_view(), name="instance-plaza-pack-daily"),
    path("plaza/packs/options/", InstancePlazaPackOptionsEndpoint.as_view(), name="instance-plaza-pack-options"),
    path("plaza/packs/gifts/", InstancePlazaPackGiftsEndpoint.as_view(), name="instance-plaza-pack-gifts"),
    path(
        "plaza/packs/gifts/preview/",
        InstancePlazaPackGiftPreviewEndpoint.as_view(),
        name="instance-plaza-pack-gift-preview",
    ),
    # Paradise: katalog koleksi Plaza (hanya baca), hanya di God Mode.
    path("plaza/catalog/", InstancePlazaCatalogEndpoint.as_view(), name="instance-plaza-catalog"),
    path("plaza/studio/", InstancePlazaStudioEndpoint.as_view(), name="instance-plaza-studio"),
    # Paradise: aplikasi internal yang login lewat akun Space (SSO, paradise/SSO.md).
    path("apps/", InstanceAppsEndpoint.as_view(), name="instance-apps"),
    path("apps/<uuid:pk>/", InstanceAppsEndpoint.as_view(), name="instance-app"),
    path("apps/<uuid:pk>/secret/", InstanceAppSecretEndpoint.as_view(), name="instance-app-secret"),
    path("apps/<uuid:pk>/roles/", InstanceAppRolesEndpoint.as_view(), name="instance-app-roles"),
    path("apps/<uuid:pk>/access/", InstanceAppAccessEndpoint.as_view(), name="instance-app-access"),
    path(
        "apps/<uuid:pk>/access/import/",
        InstanceAppAccessImportEndpoint.as_view(),
        name="instance-app-access-import",
    ),
    path(
        "apps/<uuid:pk>/access/<uuid:akses_id>/",
        InstanceAppAccessEndpoint.as_view(),
        name="instance-app-access-detail",
    ),
    path(
        "configurations/disable-email-feature/",
        DisableEmailFeatureEndpoint.as_view(),
        name="disable-email-configuration",
    ),
    path(
        "admins/sign-in/",
        InstanceAdminSignInEndpoint.as_view(),
        name="instance-admin-sign-in",
    ),
    path(
        "admins/sign-up/",
        InstanceAdminSignUpEndpoint.as_view(),
        name="instance-admin-sign-in",
    ),
    path(
        "admins/sign-up-screen-visited/",
        SignUpScreenVisitedEndpoint.as_view(),
        name="instance-sign-up",
    ),
    path(
        "email-credentials-check/",
        EmailCredentialCheckEndpoint.as_view(),
        name="email-credential-check",
    ),
    # Pratinjau semua email (baca-saja, tanpa SMTP) untuk God Mode > Email > Preview.
    path("email-preview/", InstanceEmailPreviewEndpoint.as_view(), name="instance-email-preview"),
    path("email-preview/<str:key>/", InstanceEmailPreviewEndpoint.as_view(), name="instance-email-preview-detail"),
    path(
        "email-preview/<str:key>/send/",
        InstanceEmailPreviewSendEndpoint.as_view(),
        name="instance-email-preview-send",
    ),
    path(
        "workspace-slug-check/",
        InstanceWorkSpaceAvailabilityCheckEndpoint.as_view(),
        name="instance-workspace-availability",
    ),
    path("workspaces/", InstanceWorkSpaceEndpoint.as_view(), name="instance-workspace"),
    # Kustomisasi Paradise. Menggantikan endpoint workspace-level lama
    # di app/urls/paradise.py: jejak audit sengaja hanya terbaca dari God Mode.
    path("audit-logs/", InstanceAuditLogEndpoint.as_view(), name="instance-audit-logs"),
    # TPA, tong sampah lintas project, hanya Super Admin.
    path("trash/", InstanceTrashEndpoint.as_view(), name="instance-trash"),
    path(
        "trash/<str:trash_type>/<uuid:pk>/",
        InstanceTrashEndpoint.as_view(),
        name="instance-trash-item",
    ),
    # Kelola member, satu-satunya pintu masuk akun selama signup mati.
    path("members/", InstanceMemberEndpoint.as_view(), name="instance-members"),
    # Paradise: bawaan akun baru (KEP-44). Sebelum <uuid:pk> supaya jelas tak bentrok.
    path("members/defaults/", InstanceMemberDefaultsEndpoint.as_view(), name="instance-member-defaults"),
    path(
        "members/defaults/apply/",
        InstanceMemberDefaultsApplyEndpoint.as_view(),
        name="instance-member-defaults-apply",
    ),
    path("members/default-password/", InstanceDefaultPasswordEndpoint.as_view(), name="instance-default-password"),
    path(
        "members/<uuid:pk>/impersonate/",
        InstanceMemberImpersonateEndpoint.as_view(),
        name="instance-member-impersonate",
    ),
    # Paradise: cara masuk tanpa kata sandi milik member (lihat + atur ulang, paradise/MASUK.md).
    path(
        "members/<uuid:pk>/sign-in-methods/",
        InstanceMemberSignInMethodsEndpoint.as_view(),
        name="instance-member-sign-in-methods",
    ),
    path(
        "members/<uuid:pk>/sign-in-methods/unlock/",
        InstanceMemberSignInUnlockEndpoint.as_view(),
        name="instance-member-sign-in-unlock",
    ),
    # Paradise: bawaan project baru (visibilitas, zona waktu, arsip/tutup otomatis).
    path("projects/defaults/", InstanceProjectDefaultsEndpoint.as_view(), name="instance-project-defaults"),
    path("members/<uuid:pk>/", InstanceMemberEndpoint.as_view(), name="instance-member"),
    # Paradise: pengaturan pribadi member (bahasa, awal pekan, saklar notifikasi)
    path(
        "members/<uuid:pk>/preferences/",
        InstanceMemberPreferenceEndpoint.as_view(),
        name="instance-member-preferences",
    ),
    # Paradise: kartu profil member (baca saja)
    path("members/<uuid:pk>/profile/", InstanceMemberProfileEndpoint.as_view(), name="instance-member-profile"),
    # Paradise: pemantauan sesi & aktivitas
    path(
        "members/<uuid:pk>/sessions/",
        InstanceMemberSessionEndpoint.as_view(),
        name="instance-member-sessions",
    ),
    path("activity/", InstanceActivityEndpoint.as_view(), name="instance-activity"),
    path(
        "login-history/",
        InstanceLoginHistoryEndpoint.as_view(),
        name="instance-login-history",
    ),
    # Hierarki organisasi, BACA-SAJA: jenjang, pengawasan, dan siapa yang belum
    # punya atasan. Yang mengisinya belum diputuskan user, jadi belum ada endpoint
    # tulis -- lihat .herdr/hierarki-desain.md pertanyaan #4.
    path("hierarki/", InstanceHierarkiEndpoint.as_view(), name="instance-hierarki"),
    # Keanggotaan divisi (tambah/hapus/ubah peran) dari God Mode. Endpoint
    # project biasa memeriksa keanggotaan PEMANGGIL per divisi — dari sini rapuh
    # (403 di tengah simpan bertahap). Satu panggilan atomik di sini.
    path("divisi-anggota/", InstanceDivisiAnggotaEndpoint.as_view(), name="instance-divisi-anggota"),
    # Struktur divisi -> departemen -> project (KEP-29).
    path("organisasi/", InstanceOrganisasiEndpoint.as_view(), name="instance-organisasi"),
    path("organisasi/cabang/", InstanceCabangEndpoint.as_view(), name="instance-organisasi-cabang"),
    path("organisasi/cabang/<uuid:pk>/", InstanceCabangEndpoint.as_view(), name="instance-organisasi-cabang-detail"),
    path("organisasi/divisi/", InstanceDivisiEndpoint.as_view(), name="instance-organisasi-divisi"),
    path("organisasi/divisi/<uuid:pk>/", InstanceDivisiEndpoint.as_view(), name="instance-organisasi-divisi-detail"),
    # Literal "dari-project" sebelum <uuid:pk> supaya tidak dibaca sebagai id.
    path(
        "organisasi/departemen/dari-project/",
        InstanceDepartemenDariProjectEndpoint.as_view(),
        name="instance-organisasi-departemen-dari-project",
    ),
    path("organisasi/departemen/", InstanceDepartemenEndpoint.as_view(), name="instance-organisasi-departemen"),
    path(
        "organisasi/departemen/<uuid:pk>/",
        InstanceDepartemenEndpoint.as_view(),
        name="instance-organisasi-departemen-detail",
    ),
]
