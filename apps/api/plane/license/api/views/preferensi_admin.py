# Copyright (c) 2023-present Plane Software, Inc. and contributors
# Kustomisasi Paradise Task Tracker: God Mode reads and writes the Space display preferences
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""`Profile.theme` for the signed-in admin, through the admin session.

God Mode has its own cookie, so it cannot call /api/users/me/profile/ (that route reads
the Space cookie, which may not exist). This endpoint gives the same field: the light,
dark, contrast or custom theme and the KEP-64 display preferences (scheme, hue, font,
density, motion). A change made in God Mode is saved to the same profile, so Space shows
it on its next load and the other way round. Only `theme` is writable here.
"""

from rest_framework import status
from rest_framework.response import Response

from plane.db.models import Profile
from plane.utils.bawaan_member import bersihkan_tema

from .base import BaseAPIView

TEMA_SAH = ("system", "light", "dark", "light-contrast", "dark-contrast", "custom")


class InstanceAdminPreferencesEndpoint(BaseAPIView):
    def get(self, request):
        profile, _ = Profile.objects.get_or_create(user=request.user)
        return Response({"theme": profile.theme or {}}, status=status.HTTP_200_OK)

    def patch(self, request):
        tema = request.data.get("theme")
        if not isinstance(tema, dict):
            return Response({"theme": ["Must be an object."]}, status=status.HTTP_400_BAD_REQUEST)
        if "theme" in tema and tema["theme"] not in TEMA_SAH:
            return Response(
                {"theme": [f"theme must be one of: {', '.join(TEMA_SAH)}."]}, status=status.HTTP_400_BAD_REQUEST
            )
        profile, _ = Profile.objects.get_or_create(user=request.user)
        # Merged, not replaced: God Mode only sends what it changed.
        profile.theme = bersihkan_tema({**(profile.theme or {}), **tema})
        profile.save(update_fields=["theme", "updated_at"])
        return Response({"theme": profile.theme}, status=status.HTTP_200_OK)
