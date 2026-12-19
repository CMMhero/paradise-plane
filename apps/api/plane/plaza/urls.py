# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: API internal untuk Paradise Plaza
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

from django.urls import path

from plane.plaza.views import (
    PlazaHolidaysEndpoint,
    PlazaIssueEndpoint,
    PlazaIssueStateEndpoint,
    PlazaUserIssuesEndpoint,
    PlazaUsersEndpoint,
    PlazaWorklogEndpoint,
)

urlpatterns = [
    path("users/", PlazaUsersEndpoint.as_view(), name="plaza-users"),
    path("users/<uuid:sub>/issues/", PlazaUserIssuesEndpoint.as_view(), name="plaza-user-issues"),
    path("issues/<uuid:issue_id>/", PlazaIssueEndpoint.as_view(), name="plaza-issue"),
    path("issues/<uuid:issue_id>/state/", PlazaIssueStateEndpoint.as_view(), name="plaza-issue-state"),
    path("issues/<uuid:issue_id>/worklogs/", PlazaWorklogEndpoint.as_view(), name="plaza-worklogs"),
    path("holidays/", PlazaHolidaysEndpoint.as_view(), name="plaza-holidays"),
]
