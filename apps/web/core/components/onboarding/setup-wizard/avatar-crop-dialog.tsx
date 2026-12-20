/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: wizard sambutan (onboarding)
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Pilih, potong (persegi, zoom + geser), lalu unggah foto profil lewat jalur
 * unggah avatar yang sama dengan Settings (`uploadUserAsset`, USER_AVATAR).
 * Pratinjau digambar di canvas dengan hitungan yang sama dengan hasil unggahan,
 * jadi yang terlihat itulah yang tersimpan. Geser dengan tetikus/jari atau
 * tombol panah; zoom dengan penggeser atau + / -.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import { observer } from "mobx-react";
import { useDropzone } from "react-dropzone";
// plane imports
import { ACCEPTED_AVATAR_IMAGE_MIME_TYPES_FOR_REACT_DROPZONE, MAX_FILE_SIZE } from "@plane/constants";
import { useTranslation } from "@plane/i18n";
import { Button } from "@plane/propel/button";
import { UserCirclePropertyIcon } from "@plane/propel/icons";
import { TOAST_TYPE, setToast } from "@plane/propel/toast";
import { EFileAssetType } from "@plane/types";
import { EModalPosition, EModalWidth, ModalCore } from "@plane/ui";
// hooks
import { useUploadFailureText } from "@/hooks/use-upload-error-reporter";
// lib
import type { TCropInput } from "@/lib/setup-wizard";
import {
  AVATAR_OUTPUT_SIZE,
  AVATAR_ZOOM_MAX,
  AVATAR_ZOOM_MIN,
  clampCropOffset,
  computeCropRect,
} from "@/lib/setup-wizard";
// services
import { FileService } from "@/services/file.service";

const fileService = new FileService();
const MAX_FILE_SIZE_MB = Math.round(MAX_FILE_SIZE / (1024 * 1024));
const PREVIEW_SIZE = 256;
const KEY_STEP = 0.03;

type Props = {
  isOpen: boolean;
  onClose: () => void;
  onUploaded: (assetUrl: string) => Promise<void>;
};

type TLoaded = { file: File; image: HTMLImageElement; url: string };

const revokeUrl = (ref: { current: string | null }) => {
  if (ref.current) URL.revokeObjectURL(ref.current);
  ref.current = null;
};

const drawCrop = (
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
  crop: Omit<TCropInput, "naturalWidth" | "naturalHeight">
) => {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const rect = computeCropRect({ ...crop, naturalWidth: image.naturalWidth, naturalHeight: image.naturalHeight });
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, rect.sx, rect.sy, rect.size, rect.size, 0, 0, canvas.width, canvas.height);
};

export const AvatarCropDialog = observer(function AvatarCropDialog({ isOpen, onClose, onUploaded }: Props) {
  const { t } = useTranslation();
  const describeUploadFailure = useUploadFailureText();
  // states
  const [loaded, setLoaded] = useState<TLoaded | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ offsetX: 0, offsetY: 0 });
  const [uploading, setUploading] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{ x: number; y: number } | null>(null);

  // object URL gambar yang sedang dipotong; dicabut saat diganti, direset, atau komponen dilepas
  const urlRef = useRef<string | null>(null);

  const reset = useCallback(() => {
    revokeUrl(urlRef);
    setLoaded(null);
    setZoom(1);
    setOffset({ offsetX: 0, offsetY: 0 });
  }, []);

  useEffect(() => () => revokeUrl(urlRef), []);

  const onDrop = (files: File[]) => {
    const file = files[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.addEventListener(
      "load",
      () => {
        revokeUrl(urlRef);
        urlRef.current = url;
        setLoaded({ file, image, url });
        setZoom(1);
        setOffset({ offsetX: 0, offsetY: 0 });
      },
      { once: true }
    );
    image.addEventListener(
      "error",
      () => {
        URL.revokeObjectURL(url);
        setToast({ type: TOAST_TYPE.ERROR, title: t("onboarding_ui.image_bad_format") });
      },
      { once: true }
    );
    image.src = url;
  };

  const { getRootProps, getInputProps, isDragActive, fileRejections, open } = useDropzone({
    onDrop,
    accept: ACCEPTED_AVATAR_IMAGE_MIME_TYPES_FOR_REACT_DROPZONE,
    maxSize: MAX_FILE_SIZE,
    multiple: false,
    noClick: Boolean(loaded),
    noKeyboard: Boolean(loaded),
  });

  // gambar ulang pratinjau setiap kali potongan berubah
  useEffect(() => {
    if (loaded && canvasRef.current) drawCrop(canvasRef.current, loaded.image, { zoom, ...offset });
  }, [loaded, zoom, offset]);

  const move = (dx: number, dy: number) => {
    if (!loaded) return;
    setOffset((o) =>
      clampCropOffset({
        naturalWidth: loaded.image.naturalWidth,
        naturalHeight: loaded.image.naturalHeight,
        zoom,
        offsetX: o.offsetX + dx,
        offsetY: o.offsetY + dy,
      })
    );
  };

  const changeZoom = (value: number) => {
    if (!loaded) return;
    const next = Math.min(AVATAR_ZOOM_MAX, Math.max(AVATAR_ZOOM_MIN, value));
    setZoom(next);
    setOffset((o) =>
      clampCropOffset({
        naturalWidth: loaded.image.naturalWidth,
        naturalHeight: loaded.image.naturalHeight,
        zoom: next,
        ...o,
      })
    );
  };

  const onPointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { x: e.clientX, y: e.clientY };
  };
  const onPointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current) return;
    const width = e.currentTarget.getBoundingClientRect().width || PREVIEW_SIZE;
    // menyeret gambar ke kanan = potongan bergeser ke kiri
    move(-(e.clientX - dragRef.current.x) / width, -(e.clientY - dragRef.current.y) / width);
    dragRef.current = { x: e.clientX, y: e.clientY };
  };
  const onPointerUp = () => {
    dragRef.current = null;
  };

  const onKeyDown = (e: KeyboardEvent<HTMLCanvasElement>) => {
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [KEY_STEP, 0],
      ArrowRight: [-KEY_STEP, 0],
      ArrowUp: [0, KEY_STEP],
      ArrowDown: [0, -KEY_STEP],
    };
    const delta = moves[e.key];
    if (delta) {
      e.preventDefault();
      move(delta[0], delta[1]);
    } else if (e.key === "+" || e.key === "=") {
      e.preventDefault();
      changeZoom(zoom + 0.1);
    } else if (e.key === "-") {
      e.preventDefault();
      changeZoom(zoom - 0.1);
    }
  };

  const handleClose = () => {
    if (uploading) return;
    reset();
    onClose();
  };

  const handleSave = async () => {
    if (!loaded) return;
    setUploading(true);
    try {
      const output = document.createElement("canvas");
      output.width = AVATAR_OUTPUT_SIZE;
      output.height = AVATAR_OUTPUT_SIZE;
      drawCrop(output, loaded.image, { zoom, ...offset });
      const type = loaded.file.type === "image/png" ? "image/png" : "image/jpeg";
      const blob = await new Promise<Blob | null>((resolve) => output.toBlob(resolve, type, 0.92));
      if (!blob) throw new Error("crop failed");
      const name = loaded.file.name.replace(/\.[^.]+$/, "") + (type === "image/png" ? ".png" : ".jpg");
      const cropped = new File([blob], name, { type });
      const { asset_url } = await fileService.uploadUserAsset(
        { entity_identifier: "", entity_type: EFileAssetType.USER_AVATAR },
        cropped
      );
      await onUploaded(asset_url);
      reset();
      onClose();
    } catch (error) {
      setToast({ type: TOAST_TYPE.ERROR, title: t("error"), message: describeUploadFailure(error).message });
    } finally {
      setUploading(false);
    }
  };

  return (
    <ModalCore isOpen={isOpen} handleClose={handleClose} position={EModalPosition.CENTER} width={EModalWidth.MD}>
      <div className="flex flex-col gap-4 p-5">
        <h3 className="text-h6-medium text-primary">{t("setup_wizard_ui.profile.crop_title")}</h3>
        {loaded ? (
          <>
            <div className="relative mx-auto aspect-square w-full max-w-64 overflow-hidden rounded-lg bg-layer-3">
              <canvas
                ref={canvasRef}
                width={PREVIEW_SIZE * 2}
                height={PREVIEW_SIZE * 2}
                tabIndex={0}
                aria-label={t("setup_wizard_ui.profile.crop_hint")}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
                onKeyDown={onKeyDown}
                className="size-full cursor-move touch-none focus-visible:ring-2 focus-visible:ring-accent-strong focus-visible:outline-none"
              />
              {/* lingkaran: bagian yang tampil sebagai avatar bulat */}
              <span
                aria-hidden
                className="pointer-events-none absolute inset-0 rounded-full shadow-[0_0_0_999px_rgb(0_0_0/0.45)]"
              />
            </div>
            <p className="text-center text-caption-md-medium text-tertiary">{t("setup_wizard_ui.profile.crop_hint")}</p>
            <label className="flex items-center gap-3 text-body-sm-medium text-secondary">
              <span className="shrink-0">{t("setup_wizard_ui.profile.zoom")}</span>
              <input
                type="range"
                min={AVATAR_ZOOM_MIN}
                max={AVATAR_ZOOM_MAX}
                step={0.01}
                value={zoom}
                onChange={(e) => changeZoom(Number(e.target.value))}
                className="flex-1 cursor-pointer"
              />
            </label>
            <Button variant="link" size="base" className="self-start" onClick={open}>
              {t("setup_wizard_ui.profile.crop_pick_other")}
            </Button>
            <input {...getInputProps()} />
          </>
        ) : (
          <div
            {...getRootProps()}
            className="grid h-64 cursor-pointer place-items-center rounded-lg border-2 border-dashed border-subtle p-6 text-center hover:bg-surface-2 focus:ring-2 focus:ring-accent-strong focus:outline-none"
          >
            <div>
              <UserCirclePropertyIcon className="mx-auto size-14 text-secondary" />
              <span className="mt-2 block text-body-sm-medium text-secondary">
                {isDragActive ? t("onboarding_ui.image_drop_active") : t("onboarding_ui.image_drop_idle")}
              </span>
            </div>
            <input {...getInputProps()} />
          </div>
        )}
        {fileRejections.length > 0 && (
          <p role="alert" className="text-body-sm-regular text-danger-primary">
            {fileRejections[0]?.errors[0]?.code === "file-too-large"
              ? t("onboarding_ui.image_too_large", { size: MAX_FILE_SIZE_MB })
              : t("onboarding_ui.image_bad_format")}
          </p>
        )}
        <p className="text-caption-md-medium text-tertiary">{t("onboarding_ui.image_formats")}</p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" size="lg" onClick={handleClose} disabled={uploading}>
            {t("common.cancel")}
          </Button>
          <Button variant="primary" size="lg" onClick={() => void handleSave()} disabled={!loaded} loading={uploading}>
            {uploading ? t("onboarding_ui.image_uploading") : t("onboarding_ui.image_upload_save")}
          </Button>
        </div>
      </div>
    </ModalCore>
  );
});
