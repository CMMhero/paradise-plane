# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Python import
import os

# Third party import
import anthropic
import requests

from rest_framework import status
from rest_framework.response import Response

# Module import
from plane.app.permissions import ROLE, allow_permission
from plane.app.serializers import ProjectLiteSerializer, WorkspaceLiteSerializer
from plane.db.models import Project, Workspace
from plane.license.utils.instance_value import get_configuration_value
from plane.utils.claude import KonfigurasiClaude, klien, konfigurasi_claude, teks_jawaban
from plane.utils.exception_logger import log_exception

from ..base import BaseAPIView


def get_llm_response(task, prompt, konfigurasi: KonfigurasiClaude) -> str | None:
    """Jawaban Claude untuk asisten AI di editor, atau None kalau gagal."""
    try:
        pesan = klien(konfigurasi).messages.create(
            model=konfigurasi.model,
            max_tokens=4096,
            output_config={"effort": "low"},
            messages=[{"role": "user", "content": f"{task}\n{prompt or ''}"}],
        )
    except anthropic.APIError as e:
        log_exception(e)
        return None
    return teks_jawaban(pesan) or None


class GPTIntegrationEndpoint(BaseAPIView):
    @allow_permission([ROLE.ADMIN, ROLE.MEMBER])
    def post(self, request, slug, project_id):
        konfigurasi = konfigurasi_claude()

        if konfigurasi is None:
            return Response(
                {"error": "LLM provider API key and model are required"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        task = request.data.get("task", False)
        if not task:
            return Response({"error": "Task is required"}, status=status.HTTP_400_BAD_REQUEST)

        text = get_llm_response(task, request.data.get("prompt", False), konfigurasi)
        if not text:
            return Response(
                {"error": "An internal error has occurred."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

        workspace = Workspace.objects.get(slug=slug)
        project = Project.objects.get(pk=project_id)

        return Response(
            {
                "response": text,
                "response_html": text.replace("\n", "<br/>"),
                "project_detail": ProjectLiteSerializer(project).data,
                "workspace_detail": WorkspaceLiteSerializer(workspace).data,
            },
            status=status.HTTP_200_OK,
        )


class WorkspaceGPTIntegrationEndpoint(BaseAPIView):
    @allow_permission(allowed_roles=[ROLE.ADMIN, ROLE.MEMBER], level="WORKSPACE")
    def post(self, request, slug):
        konfigurasi = konfigurasi_claude()

        if konfigurasi is None:
            return Response(
                {"error": "LLM provider API key and model are required"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        task = request.data.get("task", False)
        if not task:
            return Response({"error": "Task is required"}, status=status.HTTP_400_BAD_REQUEST)

        text = get_llm_response(task, request.data.get("prompt", False), konfigurasi)
        if not text:
            return Response(
                {"error": "An internal error has occurred."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

        return Response(
            {
                "response": text,
                "response_html": text.replace("\n", "<br/>"),
            },
            status=status.HTTP_200_OK,
        )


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
