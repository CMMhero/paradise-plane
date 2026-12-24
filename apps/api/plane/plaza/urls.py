# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: API internal untuk Paradise Plaza
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

from django.urls import path

from plane.plaza.views import (
    PlazaCompletedIssuesEndpoint,
    PlazaHolidaysEndpoint,
    PlazaIssueEndpoint,
    PlazaPackReminderEndpoint,
    PlazaUserIssuesEndpoint,
    PlazaUsersEndpoint,
    PlazaWorklogEndpoint,
    PlazaWorkspaceEndpoint,
)
from plane.plaza.wrapped import PlazaWorkYearEndpoint

urlpatterns = [
    path("users/", PlazaUsersEndpoint.as_view(), name="plaza-users"),
    path("users/<uuid:sub>/issues/", PlazaUserIssuesEndpoint.as_view(), name="plaza-user-issues"),
    path("users/<uuid:sub>/work-year/", PlazaWorkYearEndpoint.as_view(), name="plaza-work-year"),
    path("users/<uuid:sub>/pack-reminder/", PlazaPackReminderEndpoint.as_view(), name="plaza-pack-reminder"),
    path("issues/completed/", PlazaCompletedIssuesEndpoint.as_view(), name="plaza-completed-issues"),
    path("issues/<uuid:issue_id>/", PlazaIssueEndpoint.as_view(), name="plaza-issue"),
    path("issues/<uuid:issue_id>/worklogs/", PlazaWorklogEndpoint.as_view(), name="plaza-worklogs"),
    path("workspace/", PlazaWorkspaceEndpoint.as_view(), name="plaza-workspace"),
    path("holidays/", PlazaHolidaysEndpoint.as_view(), name="plaza-holidays"),
]
