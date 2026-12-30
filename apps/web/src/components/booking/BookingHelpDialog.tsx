"use client";

import {
  useEffect,
  useId,
  useRef,
  type PointerEvent
} from "react";
import { CloseIcon } from "./icons";

export interface BookingHelpDialogProps {
  readonly open: boolean;
  readonly businessName: string;
  readonly onClose: () => void;
}

const BOOKING_GUIDE_STEPS = [
  {
    number: "1",
    title: "Elige el servicio o clase grupal",
    description:
      "Selecciona la atención individual o la clase con cupo que buscas. Si el lugar cuenta con varios especialistas o salas, escoge con quién prefieres asistir."
  },
  {
    number: "2",
    title: "Toca el día y un horario libre",
    description:
      "Recorre el calendario del mes y elige cualquiera de las horas disponibles. En clases grupales verás cuántos lugares quedan libres en ese momento."
  },
  {
    number: "3",
    title: "Anota tu nombre y celular para confirmar",
    description:
      "Escribe tus datos y pulsa Confirmar reserva. Recibirás tu código en pantalla y, si una hora se ocupa mientras escribes, tus datos se conservan para elegir otra en un toque."
  }
] as const;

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

export function BookingHelpDialog({
  open,
  businessName,
  onClose
}: BookingHelpDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const pressedOutsideRef = useRef<boolean>(false);

  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
        closeButtonRef.current?.focus();
      }
      return;
    }

    if (dialog.open) {
      dialog.returnValue = "";
      dialog.close();
    }
  }, [open]);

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

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descId}
      onClose={() => {
        if (dialogRef.current) {
          dialogRef.current.returnValue = "";
        }
        onClose();
      }}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      {...closedByProps}
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl border border-subtle bg-surface p-0 text-primary backdrop:overflow-hidden backdrop:overscroll-contain backdrop:bg-primary/45 [&:modal]:overscroll-contain"
    >
      <div className="flex flex-col gap-5 p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-subtle pb-4">
          <div>
            <h2
              id={titleId}
              className="font-serif text-[1.625rem] leading-[1.15] text-primary sm:text-[1.85rem]"
            >
              Cómo apartar tu lugar
            </h2>
            <p
              id={descId}
              className="mt-1.5 text-[0.9375rem] leading-[1.5] text-muted"
            >
              Reserva en {businessName} en tres pasos sencillos, sin crear
              cuentas ni recordar contraseñas.
            </p>
          </div>

          <button
            type="button"
            aria-label="Cerrar guía para reservar"
            onClick={onClose}
            className="ui-press inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-subtle bg-subtle text-primary hover:border-strong"
          >
            <CloseIcon size={18} />
          </button>
        </div>

        <ol className="flex flex-col gap-3">
          {BOOKING_GUIDE_STEPS.map((step) => (
            <li
              key={step.number}
              className="flex items-start gap-3.5 rounded-xl border border-subtle bg-subtle/55 p-4"
            >
              <span
                aria-hidden="true"
                className="font-serif flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-spine text-[1.25rem] leading-none text-spine-ink"
              >
                {step.number}
              </span>
              <div className="min-w-0">
                <h3 className="text-[1rem] font-semibold leading-snug text-primary">
                  {step.title}
                </h3>
                <p className="mt-1 text-[0.9375rem] leading-[1.5] text-muted">
                  {step.description}
                </p>
              </div>
            </li>
          ))}
        </ol>

        <div className="flex justify-end pt-1">
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            className="ui-press touch-target inline-flex min-h-[46px] items-center justify-center rounded-xl bg-accent px-5 py-2.5 text-[0.9375rem] font-semibold text-accent-contrast hover:bg-accent-hover"
          >
            Entendido, volver a la agenda
          </button>
        </div>
      </div>
    </dialog>
  );
}
