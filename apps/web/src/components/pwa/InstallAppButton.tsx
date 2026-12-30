"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type PointerEvent
} from "react";

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: readonly string[];
  readonly userChoice: Promise<{
    readonly outcome: "accepted" | "dismissed";
    readonly platform: string;
  }>;
  prompt(): Promise<void>;
}

export interface InstallAppButtonProps {
  readonly showAlways?: boolean;
  readonly variant?: "secondary" | "primary";
  readonly label?: string;
  readonly className?: string;
}

type InstallPlatform = "prompt" | "ios" | "manual" | "hidden";

function detectIosSafari(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  const ua = window.navigator.userAgent;
  const isIosDevice =
    /iPad|iPhone|iPod/.test(ua) ||
    (window.navigator.platform === "MacIntel" &&
      window.navigator.maxTouchPoints > 1);
  return isIosDevice;
}

function detectStandalone(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  const nav = window.navigator as Navigator & {
    readonly standalone?: boolean;
  };
  if (nav.standalone === true) {
    return true;
  }
  if (typeof window.matchMedia === "function") {
    return window.matchMedia("(display-mode: standalone)").matches;
  }
  return false;
}

function isPointerOutsideDialog(
  clientX: number,
  clientY: number,
  dialog: HTMLDialogElement
): boolean {
  const rect = dialog.getBoundingClientRect();
  return (
    clientX < rect.left ||
    clientX > rect.right ||
    clientY < rect.top ||
    clientY > rect.bottom
  );
}

function DownloadPhoneIcon() {
  return (
    <svg
      width={17}
      height={17}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <rect x="6" y="2.75" width="12" height="18.5" rx="2.5" />
      <path d="M12 8v6.25" />
      <path d="M9.5 11.75L12 14.25l2.5-2.5" />
      <path d="M10.5 18h3" />
    </svg>
  );
}

function ShareIosIcon() {
  return (
    <svg
      width={18}
      height={18}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M12 3.5v11" />
      <path d="M8.5 7L12 3.5 15.5 7" />
      <path d="M6 11.5v7a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-7" />
    </svg>
  );
}

export function InstallAppButton({
  showAlways = false,
  variant = "secondary",
  label = "Instalar app",
  className = ""
}: InstallAppButtonProps) {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState<boolean>(false);
  const [isIos, setIsIos] = useState<boolean>(false);
  const [isMounted, setIsMounted] = useState<boolean>(false);
  const [isGuideOpen, setIsGuideOpen] = useState<boolean>(false);

  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const pressedOutsideRef = useRef<boolean>(false);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    setIsMounted(true);
    setIsStandalone(detectStandalone());
    setIsIos(detectIosSafari());

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setIsStandalone(true);
      setIsGuideOpen(false);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    let mediaQuery: MediaQueryList | null = null;
    const handleDisplayModeChange = (event: MediaQueryListEvent) => {
      setIsStandalone(event.matches);
    };
    if (typeof window.matchMedia === "function") {
      mediaQuery = window.matchMedia("(display-mode: standalone)");
      mediaQuery.addEventListener("change", handleDisplayModeChange);
    }

    return () => {
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt
      );
      window.removeEventListener("appinstalled", handleAppInstalled);
      mediaQuery?.removeEventListener("change", handleDisplayModeChange);
    };
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }

    if (isGuideOpen) {
      if (!dialog.open) {
        dialog.showModal();
      }
      return;
    }

    if (dialog.open) {
      dialog.returnValue = "";
      dialog.close();
    }
  }, [isGuideOpen]);

  if (!isMounted || isStandalone) {
    return null;
  }

  let platform: InstallPlatform = "hidden";
  if (deferredPrompt) {
    platform = "prompt";
  } else if (isIos) {
    platform = "ios";
  } else if (showAlways) {
    platform = "manual";
  }

  if (platform === "hidden") {
    return null;
  }

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === "accepted") {
          setDeferredPrompt(null);
        }
      } catch {
        setIsGuideOpen(true);
      }
      return;
    }

    setIsGuideOpen(true);
  };

  const handlePointerDown = (event: PointerEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current;
    if (!dialog || "closedBy" in HTMLDialogElement.prototype) {
      pressedOutsideRef.current = false;
      return;
    }
    if (event.target !== dialog) {
      pressedOutsideRef.current = false;
      return;
    }
    pressedOutsideRef.current = isPointerOutsideDialog(
      event.clientX,
      event.clientY,
      dialog
    );
  };

  const handlePointerUp = (event: PointerEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current;
    if (
      !dialog ||
      !pressedOutsideRef.current ||
      "closedBy" in HTMLDialogElement.prototype
    ) {
      pressedOutsideRef.current = false;
      return;
    }
    pressedOutsideRef.current = false;
    if (
      event.target === dialog &&
      isPointerOutsideDialog(event.clientX, event.clientY, dialog)
    ) {
      dialog.close();
    }
  };

  const closedByProps = {
    closedby: "any"
  } as Record<string, string>;

  const buttonClasses =
    variant === "primary"
      ? "bg-accent text-accent-contrast hover:bg-accent-hover font-semibold px-5 py-3 text-[0.9375rem]"
      : "border border-subtle bg-surface text-primary hover:border-strong font-medium px-3 py-2 text-[0.875rem]";

  return (
    <>
      <button
        type="button"
        onClick={() => {
          void handleInstallClick();
        }}
        className={`ui-press inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl ${buttonClasses} ${className}`}
      >
        <DownloadPhoneIcon />
        <span>{label}</span>
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        aria-describedby={descId}
        onClose={() => {
          if (dialogRef.current) {
            dialogRef.current.returnValue = "";
          }
          setIsGuideOpen(false);
        }}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        {...closedByProps}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-subtle bg-surface p-0 text-primary backdrop:bg-primary/45"
      >
        <div className="flex flex-col gap-4 p-5 sm:p-6">
          <div>
            <h2
              id={titleId}
              className="text-[1.1875rem] font-semibold leading-snug text-primary"
            >
              {isIos
                ? "Agrega Agenda Core a tu pantalla de inicio"
                : "Instala Agenda Core como aplicación"}
            </h2>
            <p
              id={descId}
              className="mt-1.5 text-[0.9375rem] leading-relaxed text-muted"
            >
              {isIos
                ? "Ábrela en un toque desde tu iPhone o iPad a pantalla completa, sin descargar nada de la tienda."
                : "Guárdala como acceso directo para revisar citas o reservar en pantalla completa."}
            </p>
          </div>

          {isIos ? (
            <ol className="flex flex-col gap-3 rounded-xl border border-subtle bg-subtle p-4 text-[0.9375rem] text-primary">
              <li className="flex items-start gap-3">
                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-surface font-semibold text-accent">
                  1
                </span>
                <span className="leading-snug">
                  Toca el botón{" "}
                  <strong className="inline-flex items-center gap-1 font-semibold">
                    Compartir <ShareIosIcon />
                  </strong>{" "}
                  en la barra de Safari.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-surface font-semibold text-accent">
                  2
                </span>
                <span className="leading-snug">
                  Elige{" "}
                  <strong className="font-semibold">
                    Agregar a pantalla de inicio
                  </strong>{" "}
                  y confirma arriba a la derecha.
                </span>
              </li>
            </ol>
          ) : (
            <ol className="flex flex-col gap-3 rounded-xl border border-subtle bg-subtle p-4 text-[0.9375rem] text-primary">
              <li className="flex items-start gap-3">
                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-surface font-semibold text-accent">
                  1
                </span>
                <span className="leading-snug">
                  Abre el menú de tu navegador en la esquina superior derecha.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-surface font-semibold text-accent">
                  2
                </span>
                <span className="leading-snug">
                  Selecciona{" "}
                  <strong className="font-semibold">
                    Instalar aplicación
                  </strong>{" "}
                  o{" "}
                  <strong className="font-semibold">
                    Agregar a pantalla de inicio
                  </strong>
                  .
                </span>
              </li>
            </ol>
          )}

          <form method="dialog" className="flex justify-end">
            <button
              type="submit"
              autoFocus
              className="ui-press inline-flex min-h-[44px] items-center justify-center rounded-xl bg-accent px-4 py-2 text-[0.9375rem] font-semibold text-accent-contrast hover:bg-accent-hover"
            >
              Entendido
            </button>
          </form>
        </div>
      </dialog>
    </>
  );
}
