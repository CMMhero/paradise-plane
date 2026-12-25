/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: gaya Collection Plaza di seluruh Space
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 *
 * Nama, avatar, dan kartu seseorang dalam gaya yang ia pakai di Plaza.
 *
 *   <PlazaName userId={id}>{name}</PlazaName>
 *   <PlazaAvatarBorder userId={id} size={40}><Avatar ... /></PlazaAvatarBorder>
 *   <PlazaProfileFrame userId={id}>...</PlazaProfileFrame>
 *   const plaza = usePlazaChatBubble(id, { mine, tail })
 *
 * Komponen kosmetiknya milik Plaza (packages/plaza-ui, alias `@plaza/ui/cosmetics`
 * di vite.config.ts) dan baru dimuat saat ada orang di layar yang memakai gaya
 * selain bawaan. Selama chunk-nya dimuat, atau bila gagal, anak-anaknya tampil
 * biasa. Komponennya murni (kelas + CSS), jadi tak butuh `PlazaRoot`. Gerak
 * berhenti di bawah prefers-reduced-motion (cosmetics.css), dan nama tetap teks
 * biasa, jadi gaya tidak pernah jadi satu-satunya penanda orangnya.
 */

import { Component, lazy, Suspense, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
// hooks
import { usePlazaStyles } from "@/hooks/use-plaza-styles";
// lib
import { PLAZA_DEFAULT_STYLES } from "@/lib/plaza-styles";

let cosmetics: Promise<typeof import("@plaza/ui/cosmetics")> | null = null;
const loadCosmetics = () => (cosmetics ??= import("@plaza/ui/cosmetics"));

const LazyStyledName = lazy(() => loadCosmetics().then((m) => ({ default: m.StyledName })));
const LazyAvatarBorder = lazy(() => loadCosmetics().then((m) => ({ default: m.AvatarBorder })));
const LazyAppBackdrop = lazy(() => loadCosmetics().then((m) => ({ default: m.AppBackdrop })));
const LazyProfileFrame = lazy(() => loadCosmetics().then((m) => ({ default: m.ProfileFrame })));

/** Chunk yang gagal dimuat (jaringan putus saat deploy) = tampilan biasa, bukan layar rusak. */
class PlainOnError extends Component<{ plain: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.plain : this.props.children;
  }
}

const Styled = ({ plain, children }: { plain: ReactNode; children: ReactNode }) => (
  <PlainOnError plain={plain}>
    <Suspense fallback={plain}>{children}</Suspense>
  </PlainOnError>
);

type TCosmetics = Awaited<ReturnType<typeof loadCosmetics>>;
/** Modulnya sesudah termuat sekali, supaya pesan berikutnya langsung bergaya sejak render pertama. */
let loaded: TCosmetics | null = null;

/**
 * Gelembung obrolan yang dipilih pengirimnya di lobby Plaza: kelas dan variabel
 * warna untuk elemen gelembungnya sendiri (di Obrolan elemen itu pemicu menu klik
 * kanan, jadi tidak dibungkus). `null` = gambar gelembung biasa: gaya `classic`,
 * Plaza mati, chunk belum termuat, atau id yang tak dikenal.
 */
export function usePlazaChatBubble(
  userId: string | null | undefined,
  { mine, tail }: { mine: boolean; tail: boolean }
): ReturnType<TCosmetics["chatBubbleProps"]> {
  const { chat_bubble, chat_color } = usePlazaStyles(userId);
  const wanted = chat_bubble !== PLAZA_DEFAULT_STYLES.chat_bubble;
  const [ready, setReady] = useState(loaded !== null);
  useEffect(() => {
    if (!wanted || ready) return;
    let alive = true;
    loadCosmetics().then(
      (module) => {
        loaded = module;
        if (alive) setReady(true);
        return undefined;
      },
      () => undefined
    );
    return () => {
      alive = false;
    };
  }, [wanted, ready]);
  return useMemo(
    () =>
      wanted && ready && loaded ? loaded.chatBubbleProps({ style: chat_bubble, colour: chat_color, mine, tail }) : null,
    [wanted, ready, chat_bubble, chat_color, mine, tail]
  );
}

type TNameProps = {
  userId: string | null | undefined;
  children: ReactNode;
  className?: string;
  as?: "span" | "strong" | "div";
};

/** Nama dalam gaya yang dipakai orangnya. Bawaan = `children` di dalam `as` biasa. */
export function PlazaName({ userId, children, className, as: Tag = "span" }: TNameProps) {
  const { name_style } = usePlazaStyles(userId);
  const plain = <Tag className={className}>{children}</Tag>;
  if (name_style === PLAZA_DEFAULT_STYLES.name_style) return plain;
  return (
    <Styled plain={plain}>
      <LazyStyledName nameStyle={name_style} className={className} as={Tag}>
        {children}
      </LazyStyledName>
    </Styled>
  );
}

type TAvatarProps = {
  userId: string | null | undefined;
  /** Ukuran avatar dalam px; menentukan tebal cincinnya. */
  size?: number;
  children: ReactNode;
  className?: string;
};

/** Cincin avatar yang dipakai orangnya. Bawaan = avatarnya saja, tanpa elemen tambahan. */
export function PlazaAvatarBorder({ userId, size = 40, children, className }: TAvatarProps) {
  const { border } = usePlazaStyles(userId);
  if (border === PLAZA_DEFAULT_STYLES.border) return <>{children}</>;
  return (
    <Styled plain={children}>
      <LazyAvatarBorder border={border} size={size} className={className}>
        {children}
      </LazyAvatarBorder>
    </Styled>
  );
}

/**
 * Latar Plaza di belakang seluruh aplikasi: satu lapisan diam di belakang panel, hanya untuk orangnya sendiri.
 * Teks tidak pernah langsung di atasnya; navbar, sidebar, dan panel isi tetap berpermukaan penuh.
 */
export function PlazaAppBackdrop({ background }: { background: string | null }) {
  if (!background) return null;
  return (
    <Styled plain={null}>
      <LazyAppBackdrop background={background} />
    </Styled>
  );
}

type TFrameProps = {
  userId: string | null | undefined;
  children: ReactNode;
  className?: string;
  /** Permukaan isi di dalam bingkai, supaya bingkainya terbaca sebagai tepi. */
  innerClassName?: string;
};

/**
 * Bingkai kartu dan latar di belakangnya. Bawaan = `children` di dalam div
 * `className` biasa. Isi di dalam bingkai diberi `innerClassName` (permukaan
 * kartu), karena bingkai Plaza adalah padding berwarna di sekeliling isinya.
 */
export function PlazaProfileFrame({ userId, children, className, innerClassName }: TFrameProps) {
  const { card_style, background } = usePlazaStyles(userId);
  const plain = <div className={className}>{children}</div>;
  if (card_style === PLAZA_DEFAULT_STYLES.card_style && background === PLAZA_DEFAULT_STYLES.background) return plain;
  return (
    <Styled plain={plain}>
      <LazyProfileFrame cardStyle={card_style} background={background} className={className}>
        <div className={innerClassName}>{children}</div>
      </LazyProfileFrame>
    </Styled>
  );
}

type TCardSurfaceProps = {
  userId: string | null | undefined;
  children: ReactNode;
  /** Isi kartu: lebar, padding, dan jarak antar-bagian. Dipakai di tampilan biasa maupun bergaya. */
  bodyClassName: string;
  /** Sudut permukaan isi di dalam bingkai. */
  innerRadiusClassName?: string;
  /** Warna permukaan isi di dalam bingkai; samakan dengan latar popup-nya. */
  surfaceClassName?: string;
};

/**
 * Seluruh isi popup/kartu satu orang dalam bingkai dan latar Plaza-nya, seperti
 * kartu profil di Plaza sendiri (bukan hanya kepala kartunya). Bawaan, selama
 * chunk dimuat, atau bila gagal: `children` di dalam div `bodyClassName` saja,
 * jadi popup tampak persis seperti sebelumnya. Bergaya: sedikit ruang di tepi
 * panel, lalu latar, bingkai, dan permukaan isi dengan `bodyClassName` yang sama.
 */
export function PlazaCardSurface({
  userId,
  children,
  bodyClassName,
  innerRadiusClassName = "rounded-xl",
  surfaceClassName = "bg-surface-1",
}: TCardSurfaceProps) {
  const { card_style, background } = usePlazaStyles(userId);
  const plain = <div className={bodyClassName}>{children}</div>;
  if (card_style === PLAZA_DEFAULT_STYLES.card_style && background === PLAZA_DEFAULT_STYLES.background) return plain;
  return (
    <Styled plain={plain}>
      {/* Popup kecil: sudut dalam yang lebih kecil. Bingkainya sendiri yang menghitung sudut luarnya. */}
      <div className="p-1.5 [--pz-rim:0.625rem] [--pz-round:0.75rem]" data-plaza-card-surface="">
        <LazyProfileFrame cardStyle={card_style} background={background}>
          <div className={`${innerRadiusClassName} ${surfaceClassName} ${bodyClassName}`}>{children}</div>
        </LazyProfileFrame>
      </div>
    </Styled>
  );
}
