# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Python import
import os

# Third party import
import requests

from rest_framework import status
from rest_framework.response import Response

# Module import
from plane.license.utils.instance_value import get_configuration_value
from plane.utils.exception_logger import log_exception

from ..base import BaseAPIView


class UnsplashEndpoint(BaseAPIView):
    def get(self, request):
        (UNSPLASH_ACCESS_KEY,) = get_configuration_value(
            [
                {
                    "key": "UNSPLASH_ACCESS_KEY",
                    "default": os.environ.get("UNSPLASH_ACCESS_KEY"),
                }
            ]
        )
        # Check unsplash access key
        if not UNSPLASH_ACCESS_KEY:
            return Response([], status=status.HTTP_200_OK)

        # Query parameters
        query = request.GET.get("query", False)
        page = request.GET.get("page", 1)
        per_page = request.GET.get("per_page", 20)

        url = (
            f"https://api.unsplash.com/search/photos/?client_id={UNSPLASH_ACCESS_KEY}&query={query}&page=${page}&per_page={per_page}"
            if query
            else f"https://api.unsplash.com/photos/?client_id={UNSPLASH_ACCESS_KEY}&page={page}&per_page={per_page}"
        )

        headers = {"Content-Type": "application/json"}

        try:
            resp = requests.get(url=url, headers=headers, timeout=10)
            resp.raise_for_status()
            photos = resp.json()
        except (requests.RequestException, ValueError) as e:
            # Unsplash menolak atau tidak menjawab. Itu kegagalan pihak ketiga,
            # bukan kegagalan autentikasi KITA, jadi statusnya tidak boleh
            # diteruskan: 401 dari sini membuat web memaksa muat ulang ke layar
            # masuk, dan halaman berkedip tanpa henti. Jawab kosong, persis
            # seperti ketika kuncinya memang belum diisi.
            log_exception(e)
            return Response([], status=status.HTTP_200_OK)

        return Response(photos, status=status.HTTP_200_OK)
