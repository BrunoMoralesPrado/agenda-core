"use client";

import {
  useEffect,
  useId,
  useRef,
  type PointerEvent,
  type SyntheticEvent
} from "react";
import { AlertCircleIcon } from "./admin-icons";

export interface ConfirmActionDialogProps {
  readonly open: boolean;
  readonly title: string;
  readonly description: string;
  readonly confirmLabel: string;
  readonly cancelLabel?: string;
  readonly tone?: "danger" | "primary";
  readonly isPending?: boolean;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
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

export function ConfirmActionDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = "Cancelar",
  tone = "danger",
  isPending = false,
  onConfirm,
  onCancel
}: ConfirmActionDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const cancelButtonRef = useRef<HTMLButtonElement | null>(null);
  const confirmButtonRef = useRef<HTMLButtonElement | null>(null);
  const pressedOutsideRef = useRef<boolean>(false);

  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
        if (tone === "danger") {
          cancelButtonRef.current?.focus();
        } else {
          confirmButtonRef.current?.focus();
        }
      }
      return;
    }

    if (dialog.open) {
      dialog.returnValue = "";
      dialog.close();
    }
  }, [open, tone]);

  const handleNativeCancel = (event: SyntheticEvent<HTMLDialogElement>) => {
    if (isPending) {
      event.preventDefault();
      return;
    }
    onCancel();
  };

  const handleNativeClose = () => {
    const dialog = dialogRef.current;
    if (dialog) {
      dialog.returnValue = "";
    }
    if (open && !isPending) {
      onCancel();
    }
  };

  const handlePointerDown = (event: PointerEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current;
    if (!dialog || isPending || "closedBy" in HTMLDialogElement.prototype) {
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
      isPending ||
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
    closedby: isPending ? "none" : "any"
  } as Record<string, string>;

  const confirmButtonClass =
    tone === "danger"
      ? "bg-conflict text-accent-contrast hover:opacity-90"
      : "bg-accent text-accent-contrast hover:bg-accent-hover";

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={handleNativeCancel}
      onClose={handleNativeClose}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      {...closedByProps}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-subtle bg-surface p-0 text-primary backdrop:overflow-hidden backdrop:overscroll-contain backdrop:bg-primary/40 [&:modal]:overscroll-contain"
    >
      <div className="flex flex-col gap-4 p-5 sm:p-6">
        <div className="flex items-start gap-3">
          {tone === "danger" ? (
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-state-conflict-border bg-state-conflict-bg text-state-conflict">
              <AlertCircleIcon size={18} />
            </span>
          ) : null}
          <div className="min-w-0 flex-1">
            <h2
              id={titleId}
              className="text-[1.125rem] font-semibold leading-[1.35] text-primary"
            >
              {title}
            </h2>
            <p
              id={descriptionId}
              className="mt-1.5 text-[0.9375rem] leading-[1.5] text-muted"
            >
              {description}
            </p>
          </div>
        </div>

        <div className="mt-1 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <button
            ref={cancelButtonRef}
            type="button"
            disabled={isPending}
            onClick={onCancel}
            className="ui-press touch-target inline-flex min-h-[48px] items-center justify-center rounded-xl border border-strong bg-surface px-4 py-2.5 text-base font-medium text-primary hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-60"
          >
            {cancelLabel}
          </button>
          <button
            ref={confirmButtonRef}
            type="button"
            disabled={isPending}
            onClick={onConfirm}
            className={`ui-press touch-target inline-flex min-h-[48px] items-center justify-center rounded-xl px-4 py-2.5 text-base font-semibold disabled:cursor-not-allowed disabled:opacity-60 ${confirmButtonClass}`}
          >
            {isPending ? "Procesando..." : confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
