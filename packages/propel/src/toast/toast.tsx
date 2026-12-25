/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import * as React from "react";
import { Toast as BaseToast } from "@base-ui-components/react/toast";
import { AlertTriangle, CheckIcon, InfoIcon, XIcon } from "lucide-react";
import { CloseIcon } from "../icons/actions/close-icon";
// spinner
import { CircularBarSpinner } from "../spinners/circular-bar-spinner";
import { CLEAR_ALL_FROM, DismissButton, useSwipeAway, type SwipeWay } from "../swipe-away";
import { cn } from "../utils/classname";

export enum TOAST_TYPE {
  SUCCESS = "success",
  ERROR = "error",
  INFO = "info",
  WARNING = "warning",
  LOADING = "loading",
  LOADING_TOAST = "loading-toast",
}

type SetToastProps =
  | {
      type: TOAST_TYPE.LOADING;
      title?: string;
    }
  | {
      id?: string | number;
      type: Exclude<TOAST_TYPE, TOAST_TYPE.LOADING>;
      title: string;
      message?: string;
      actionItems?: React.ReactNode;
      /** ms sebelum tertutup sendiri; bawaan Base UI 5000. Toast dengan aksi (Undo) butuh lebih lama. */
      timeout?: number;
    };

type PromiseToastCallback<ToastData> = (data: ToastData) => string;
type ActionItemsPromiseToastCallback<ToastData> = (data: ToastData) => React.ReactNode;

type PromiseToastData<ToastData> = {
  title: string;
  message?: PromiseToastCallback<ToastData>;
  actionItems?: ActionItemsPromiseToastCallback<ToastData>;
};

type PromiseToastOptions<ToastData> = {
  loading?: string;
  success: PromiseToastData<ToastData>;
  error: PromiseToastData<ToastData>;
};

export type ToastProps = {
  theme: "light" | "dark" | "system";
  /** Teks tombol, untuk aplikasi yang punya terjemahan. */
  labels?: ToastLabels;
};

export type ToastLabels = { dismiss: string; clearAll: string };
const DEFAULT_LABELS: ToastLabels = { dismiss: "Dismiss", clearAll: "Clear all" };

/**
 * Di bawah `md` toast ada di atas layar: pergi ke atas atau ke samping. Di pojok kanan bawah: ke kanan
 * atau ke bawah. Batasnya sama dengan `max-md:` di kelasnya.
 */
const toastWays = (): readonly SwipeWay[] =>
  window.matchMedia?.("(width < 48rem)").matches ? ["up", "left", "right"] : ["right", "down"];

const NO_SWIPE: SwipeWay[] = [];

const toastManager = BaseToast.createToastManager();

export function Toast(props: ToastProps) {
  return (
    <BaseToast.Provider toastManager={toastManager}>
      <BaseToast.Portal>
        <BaseToast.Viewport data-theme={props.theme} className="group/toasts">
          <ToastList labels={props.labels ?? DEFAULT_LABELS} />
        </BaseToast.Viewport>
      </BaseToast.Portal>
    </BaseToast.Provider>
  );
}

const TOAST_DATA = {
  [TOAST_TYPE.SUCCESS]: {
    icon: <CheckIcon width={12} height={12} className="text-on-color" />,
    iconBgClassName: "bg-success-primary",
    backgroundColorClassName: "!bg-surface-1",
    borderColorClassName: "border-subtle",
  },
  [TOAST_TYPE.ERROR]: {
    icon: <XIcon width={12} height={12} className="text-on-color" />,
    iconBgClassName: "bg-danger-primary",
    backgroundColorClassName: "bg-surface-1",
    borderColorClassName: "border-subtle",
  },
  [TOAST_TYPE.WARNING]: {
    icon: <AlertTriangle width={12} height={12} className="text-on-color" />,
    iconBgClassName: "bg-warning-primary",
    backgroundColorClassName: "bg-surface-1",
    borderColorClassName: "border-subtle",
  },
  [TOAST_TYPE.INFO]: {
    icon: <InfoIcon width={12} height={12} className="text-on-color" />,
    iconBgClassName: "bg-accent-primary",
    backgroundColorClassName: "bg-surface-1",
    borderColorClassName: "border-subtle",
  },
  [TOAST_TYPE.LOADING]: {
    icon: <CircularBarSpinner className="text-on-color" />,
    iconBgClassName: "bg-layer-2",
    backgroundColorClassName: "bg-surface-1",
    borderColorClassName: "border-subtle",
  },
  [TOAST_TYPE.LOADING_TOAST]: {
    icon: <CircularBarSpinner className="text-on-color" />,
    iconBgClassName: "bg-layer-2",
    backgroundColorClassName: "bg-surface-1",
    borderColorClassName: "border-subtle",
  },
};

function ToastList({ labels }: { labels: ToastLabels }) {
  const { toasts, close } = BaseToast.useToastManager();
  const waiting = toasts.filter((toast) => toast.transitionStatus !== "ending");
  return (
    <>
      {toasts.map((toast) => (
        <ToastRender key={toast.id} id={toast.id} toast={toast} close={close} label={labels.dismiss} />
      ))}
      {waiting.length >= CLEAR_ALL_FROM && (
        <ClearAll toasts={waiting} label={labels.clearAll} onClear={() => waiting.forEach(({ id }) => close(id))} />
      )}
    </>
  );
}

/** Toast yang tampil sekaligus (`limit` bawaan Base UI). */
const SHOWN = 3;

/**
 * "Clear all". Di layar lebar ia di kiri tumpukan, jadi tidak lari dari kursor saat tumpukannya membuka; di HP di
 * bawah toast terakhir.
 */
function ClearAll({
  toasts,
  label,
  onClear,
}: {
  toasts: BaseToast.Root.ToastObject[];
  label: string;
  onClear: () => void;
}) {
  const heights = toasts.slice(0, SHOWN).map((toast) => toast.height ?? 0);
  // Tumpukan yang terbuka memakai jarak 1rem antartoast, yang tertutup hanya mengintip 10px.
  const open = heights.reduce((sum, height) => sum + height + 16, 0);
  const closed = (heights[0] ?? 0) + (SHOWN - 1) * 10 + 8;
  return (
    <button
      type="button"
      onClick={onClear}
      style={{ ["--open" as string]: `${open}px`, ["--closed" as string]: `${closed}px` }}
      className={cn(
        "absolute bottom-3 z-[1001] h-9 cursor-pointer rounded-full border border-subtle bg-surface-1 px-4 text-caption-md-medium text-primary shadow-raised-200 transition-[top] duration-500 hover:bg-layer-1 motion-reduce:transition-none md:right-[calc(350px+1.5rem)] sentuh:h-11",
        "max-md:top-[calc(0.75rem+var(--closed))] max-md:right-1/2 max-md:bottom-auto max-md:translate-x-1/2 max-md:group-data-[expanded]/toasts:top-[calc(0.75rem+var(--open))]"
      )}
    >
      {label}
    </button>
  );
}

function ToastRender({
  id,
  toast,
  close,
  label,
}: {
  id: React.Key;
  toast: BaseToast.Root.ToastObject;
  close: (id: string) => void;
  label: string;
}) {
  // Base UI menutup celahnya sendiri begitu toast ini "ending"; ia mencabutnya setelah penerbangan selesai.
  const root = React.useRef<HTMLDivElement | null>(null);
  const { ref: swipeRef, away } = useSwipeAway<HTMLDivElement>({
    ways: toastWays,
    closeUp: false,
    onAway: () => {
      // Yang terbang adalah `translate`; `transform` milik tumpukan dibekukan supaya arahnya tidak ikut dua.
      if (root.current?.getAnimations?.().length)
        root.current.style.transform = getComputedStyle(root.current).transform;
      close(toast.id);
    },
  });
  const ref = React.useCallback(
    (el: HTMLDivElement | null) => {
      root.current = el;
      swipeRef(el);
    },
    [swipeRef]
  );
  const toastData = toast.data as SetToastProps;
  const type = toastData.type as TOAST_TYPE;
  const data = TOAST_DATA[type];

  return (
    <BaseToast.Root
      ref={ref}
      toast={toast}
      key={id}
      // Usapan bawaannya mati (`[]`): tidak mulai dari atas tombol dan tidak kenal lemparan. Yang tersisa
      // darinya, menahan jam selama jari menempel, tetap jalan, kecuali di atas tombol: di sana Base UI
      // menahan jamnya dan tidak pernah melepasnya lagi.
      swipeDirection={NO_SWIPE}
      onPointerDown={(e) => {
        if ((e.target as Element).closest("button,a,input,textarea,[role='button']")) e.preventBaseUIHandler();
      }}
      className={cn(
        // Base layout and positioning
        "group flex w-[350px] max-w-[calc(100vw-1.5rem)] items-center rounded-popover border shadow-raised-200",
        "absolute right-3 bottom-3 z-[calc(1000-var(--toast-index))]",
        // Paradise: di layar HP lembar modal menempel di bawah, dan toast di pojok bawah menutupi
        // tombol aksinya (Tambah/Batal). Di bawah `md` toast pindah ke atas selebar layar.
        // `--arah` membalik arah tumpukan dan animasi: 1 = dari bawah, -1 = dari atas.
        "[--arah:1] max-md:top-3 max-md:bottom-auto max-md:left-3 max-md:w-auto max-md:[--arah:-1]",
        "ease-&lsqb;cubic-bezier(0.22,1,0.36,1)&rsqb; transition-[opacity,transform] duration-500 select-none",

        // Default transform with stacking and scaling
        "[transform:translateX(var(--toast-swipe-movement-x))_translateY(calc(var(--toast-swipe-movement-y)+calc(min(var(--toast-index),10)*-10px*var(--arah))))_scale(calc(max(0,1-(var(--toast-index)*0.1))))]",

        // Pseudo-element for gap spacing
        "after:absolute after:bottom-full after:left-0 after:h-[calc(var(--gap)+1px)] after:w-full after:content-[''] max-md:after:top-full max-md:after:bottom-auto",

        // Undur-diri tanpa gerak: hilang begitu saja.
        "motion-reduce:transition-none",

        // State-based opacity
        "data-[ending-style]:opacity-0 data-[limited]:opacity-0",

        // Starting animation
        "data-[starting-style]:[transform:translateY(calc(150%*var(--arah)))]",

        // Expanded state transform
        "data-[expanded]:[transform:translateX(var(--toast-swipe-movement-x))_translateY(calc((var(--toast-offset-y)*-1+var(--toast-index)*var(--gap)*-1)*var(--arah)+var(--toast-swipe-movement-y)))]",

        // Swipe direction endings - consolidated
        "data-[ending-style]:data-[swipe-direction=down]:[transform:translateY(calc(var(--toast-swipe-movement-y)+150%))]",
        "data-[ending-style]:data-[swipe-direction=up]:[transform:translateY(calc(var(--toast-swipe-movement-y)-150%))]",
        "data-[ending-style]:data-[swipe-direction=left]:[transform:translateX(calc(var(--toast-swipe-movement-x)-150%))_translateY(var(--offset-y))]",
        "data-[ending-style]:data-[swipe-direction=right]:[transform:translateX(calc(var(--toast-swipe-movement-x)+150%))_translateY(var(--offset-y))]",

        // Default ending transform for non-limited toasts
        "data-[ending-style]:[&:not([data-limited])]:[transform:translateY(calc(150%*var(--arah)))]",

        data.backgroundColorClassName,
        data.borderColorClassName
      )}
      style={{
        ["--gap" as string]: "1rem",
        ["--offset-y" as string]:
          "calc((var(--toast-offset-y) * -1 + (var(--toast-index) * var(--gap) * -1)) * var(--arah) + var(--toast-swipe-movement-y))",
      }}
      onMouseDown={(e) => {
        e.stopPropagation();
        e.preventDefault();
      }}
    >
      <DismissButton aria-label={label} onClick={away} className="absolute top-0 right-0" />
      <div className="flex w-full items-start gap-2 p-4 pr-11">
        <div className="py-1">
          {data.icon && (
            <div
              className={cn(
                "flex size-4 flex-shrink-0 items-center justify-center rounded-control",
                data.iconBgClassName
              )}
            >
              {data.icon}
            </div>
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <BaseToast.Title className="text-h6-medium text-primary">
            {toastData.type === TOAST_TYPE.LOADING ? (toastData.title ?? "Loading...") : toastData.title}
          </BaseToast.Title>
          {toastData.type !== TOAST_TYPE.LOADING && toastData.message && (
            <BaseToast.Description className="text-body-xs-regular text-tertiary">
              {toastData.message}
            </BaseToast.Description>
          )}
          {toastData.type !== TOAST_TYPE.LOADING && toastData.actionItems && (
            <div className="flex items-center gap-2">{toastData.actionItems}</div>
          )}
        </div>
      </div>
    </BaseToast.Root>
  );
}

// Static toast component for Storybook and documentation
export type ToastStaticProps = {
  type: TOAST_TYPE;
  title: string;
  message?: string;
  actionItems?: React.ReactNode;
  theme?: "light" | "dark";
};

export function ToastStatic({ type, title, message, actionItems, theme = "light" }: ToastStaticProps) {
  const data = TOAST_DATA[type];

  return (
    <div data-theme={theme} className="inline-block">
      <div
        className={cn(
          // Base layout and positioning
          "group flex w-[350px] max-w-full items-start rounded-popover border border-subtle-1 shadow-overlay-100",
          "relative",
          data.backgroundColorClassName,
          data.borderColorClassName
        )}
      >
        <div className="absolute top-1 right-1 cursor-default text-icon-tertiary">
          <CloseIcon strokeWidth={1.5} width={14} height={14} />
        </div>
        <div className="flex w-full items-start gap-3 p-4">
          <div className="py-1">
            {data.icon && (
              <div
                className={cn(
                  "flex size-4 flex-shrink-0 items-center justify-center rounded-control",
                  data.iconBgClassName
                )}
              >
                {data.icon}
              </div>
            )}
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <div className="text-h6-medium text-primary">
              {type === TOAST_TYPE.LOADING ? (title ?? "Loading...") : title}
            </div>
            {type !== TOAST_TYPE.LOADING && message && (
              <div className="text-body-xs-regular text-tertiary">{message}</div>
            )}
            {type !== TOAST_TYPE.LOADING && actionItems && <div className="flex items-center gap-2">{actionItems}</div>}
          </div>
        </div>
      </div>
    </div>
  );
}

export const setToast = (props: SetToastProps) => {
  let toastId: string | undefined;
  if (props.type !== TOAST_TYPE.LOADING) {
    toastId = toastManager.add({
      timeout: props.timeout,
      data: {
        type: props.type,
        title: props.title,
        message: props.message,
        actionItems: props.actionItems,
      },
    });
  } else {
    toastId = toastManager.add({
      data: {
        type: props.type,
        title: props.title,
      },
    });
  }
  return toastId;
};

export const updateToast = (id: string, props: SetToastProps) => {
  toastManager.update(id, {
    data:
      props.type === TOAST_TYPE.LOADING
        ? {
            type: TOAST_TYPE.LOADING,
            title: props.title,
          }
        : {
            type: props.type,
            title: props.title,
            message: props.message,
            actionItems: props.actionItems,
          },
  });
};

export const setPromiseToast = <ToastData,>(
  promise: Promise<ToastData>,
  options: PromiseToastOptions<ToastData>
): void => {
  // Toast "Loading..." yang sudah dibuang tetap harus mengabarkan kegagalannya: kalau tidak, orangnya
  // mengira tersimpan. Keberhasilan tidak perlu muncul lagi.
  let dismissed = false;
  const errorToast = (data: ToastData) => ({
    data: {
      type: TOAST_TYPE.ERROR,
      title: options.error.title,
      message: options.error.message?.(data),
      actionItems: options.error.actionItems?.(data),
    },
  });
  toastManager.promise(promise, {
    loading: {
      onClose: () => {
        dismissed = true;
      },
      data: {
        title: options.loading ?? "Loading...",
        type: TOAST_TYPE.LOADING,
        message: undefined,
        actionItems: undefined,
      },
    },
    success: (data) => ({
      data: {
        type: TOAST_TYPE.SUCCESS,
        title: options.success.title,
        message: options.success.message?.(data),
        actionItems: options.success.actionItems?.(data),
      },
    }),
    error: (data) => {
      const toast = errorToast(data);
      if (dismissed) toastManager.add(toast);
      return toast;
    },
  });
};

export const dismissToast = (tId: string) => {
  toastManager.close(tId);
};
