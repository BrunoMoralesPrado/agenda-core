"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type PointerEvent
} from "react";
import {
  CalendarIcon,
  ClockIcon,
  CloseIcon,
  HelpCircleIcon,
  LinkShareIcon,
  NotebookBookmarkIcon
} from "./admin-icons";

export type AdminHelpTopicId =
  | "manual-booking"
  | "schedules-holidays"
  | "share-whatsapp"
  | "install-app";

export interface AdminHelpDialogProps {
  readonly open: boolean;
  readonly initialTopic?: AdminHelpTopicId;
  readonly onClose: () => void;
}

interface HelpGuideDefinition {
  readonly id: AdminHelpTopicId;
  readonly shortLabel: string;
  readonly title: string;
  readonly summary: string;
  readonly steps: readonly string[];
  readonly tip: string;
}

const HELP_GUIDES: readonly HelpGuideDefinition[] = [
  {
    id: "manual-booking",
    shortLabel: "Cita manual",
    title: "Cómo anotar una cita manual",
    summary:
      "Si un cliente te llama o llega al mostrador, puedes apartar su lugar en segundos para que nadie más tome ese horario.",
    steps: [
      "Abre Mi Agenda y toca el botón + Anotar cita, o pulsa + Anotar aquí directamente sobre cualquier renglón libre de la hoja del día.",
      "Elige el servicio, quién atiende o en qué espacio será, y confirma la fecha y hora de inicio. La hora de salida se calcula sola según la duración del servicio.",
      "Escribe el nombre del cliente, su teléfono con clave de país y, si hace falta, un motivo breve (como primera visita o seguimiento).",
      "Pulsa Guardar cita en la agenda. Si ese horario ya estaba ocupado, verás un aviso claro sin borrar lo que escribiste para que elijas otra hora al instante."
    ],
    tip: "Las citas que anotas aquí bloquean al momento el horario en tu enlace público para evitar citas encimadas."
  },
  {
    id: "schedules-holidays",
    shortLabel: "Horarios y festivos",
    title: "Cómo cambiar horarios y festivos",
    summary:
      "Ajusta qué días abres cada semana y cierra horas o fechas puntuales cuando salgas de vacaciones o sea día festivo.",
    steps: [
      "Entra a la pestaña Horarios y bloqueos en el lomo izquierdo del cuaderno.",
      "En Horario habitual de atención, marca los días abiertos, elige la hora de apertura y cierre, y pulsa Guardar horarios. También puedes darle un turno propio a un especialista.",
      "Para cerrar un día festivo, vacaciones o pausa de comida, baja a Bloqueos y ausencias programadas.",
      "Elige si aplica a todo el negocio o a una sola persona, indica desde cuándo hasta cuándo estará cerrado y pulsa Registrar bloqueo."
    ],
    tip: "Si un plan cambia, puedes borrar cualquier bloqueo con el botón Eliminar y esos horarios volverán a abrirse enseguida."
  },
  {
    id: "share-whatsapp",
    shortLabel: "Enlace WhatsApp",
    title: "Cómo compartir tu enlace por WhatsApp",
    summary:
      "Tus clientes no necesitan instalar nada ni crear contraseña: abren tu enlace, ven horarios libres y apartan su cita.",
    steps: [
      "Abre la pestaña Apariencia y enlace en el lomo izquierdo.",
      "En la tarjeta Copiar enlace para WhatsApp, toca Copiar enlace o Copiar mensaje con enlace.",
      "Pégalo en tu estado de WhatsApp, en la descripción de tu perfil de WhatsApp Business o envíalo en cualquier conversación.",
      "También puedes dejarlo como respuesta rápida en WhatsApp Business para enviarlo con dos toques cuando te pregunten por lugares disponibles."
    ],
    tip: "Cada cita reservada desde ese enlace aparece sola en Mi Agenda sin que tengas que recargar la página."
  },
  {
    id: "install-app",
    shortLabel: "Instalar en celular",
    title: "Cómo instalar la app en tu teléfono",
    summary:
      "Guarda tu agenda como icono en la pantalla de inicio para abrirla en un toque y a pantalla completa, igual que una aplicación nativa.",
    steps: [
      "Si ves el botón Instalar app en el lomo del panel, tócalo para abrir el instalador directo de tu teléfono o navegador.",
      "En iPhone o iPad (Safari): toca el botón Compartir en la barra del navegador, elige Agregar a pantalla de inicio y pulsa Agregar.",
      "En Android (Chrome o Edge): toca Instalar app en el panel o abre el menú de tres puntos arriba a la derecha y elige Instalar aplicación.",
      "Una vez instalada, busca el icono del cuaderno de Agenda Core en tu pantalla de inicio para revisar tus citas del día."
    ],
    tip: "No ocupa espacio pesado en tu teléfono ni requiere pasar por tiendas de aplicaciones."
  }
];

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

function TopicIcon({ topicId }: { readonly topicId: AdminHelpTopicId }) {
  switch (topicId) {
    case "manual-booking":
      return <CalendarIcon size={17} />;
    case "schedules-holidays":
      return <ClockIcon size={17} />;
    case "share-whatsapp":
      return <LinkShareIcon size={17} />;
    case "install-app":
      return <NotebookBookmarkIcon size={17} />;
  }
}

export interface InlineHelpButtonProps {
  readonly label: string;
  readonly onClick: () => void;
  readonly className?: string;
}

export function InlineHelpButton({
  label,
  onClick,
  className = ""
}: InlineHelpButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`ui-press touch-target inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-strong bg-surface px-2.5 py-1.5 text-[0.875rem] font-semibold text-primary hover:border-accent hover:bg-accent-soft ${className}`}
    >
      <HelpCircleIcon size={17} className="text-accent" />
      <span className="text-[0.8125rem] font-semibold">Ayuda</span>
    </button>
  );
}

export function AdminHelpDialog({
  open,
  initialTopic = "manual-booking",
  onClose
}: AdminHelpDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const pressedOutsideRef = useRef<boolean>(false);
  const [activeTopic, setActiveTopic] =
    useState<AdminHelpTopicId>(initialTopic);

  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    if (open) {
      setActiveTopic(initialTopic);
    }
  }, [initialTopic, open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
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

  const activeGuide =
    HELP_GUIDES.find((guide) => guide.id === activeTopic) ?? HELP_GUIDES[0]!;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descId}
      onCancel={() => {
        onClose();
      }}
      onClose={() => {
        if (dialogRef.current) {
          dialogRef.current.returnValue = "";
        }
        if (open) {
          onClose();
        }
      }}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      {...closedByProps}
      className="m-auto w-[calc(100%-1.5rem)] max-w-2xl rounded-2xl border border-subtle bg-surface p-0 text-primary backdrop:overflow-hidden backdrop:overscroll-contain backdrop:bg-primary/45 [&:modal]:overscroll-contain"
    >
      <div className="flex max-h-[min(88dvh,44rem)] flex-col overflow-hidden">
        {/* Cabecera tipo cuaderno */}
        <div className="flex items-start justify-between gap-3 border-b border-subtle bg-spine px-5 py-4 text-spine-ink sm:px-6">
          <div className="min-w-0">
            <h2
              id={titleId}
              className="font-serif text-[1.5rem] leading-[1.15] text-spine-ink sm:text-[1.75rem]"
            >
              Guía rápida de tu agenda
            </h2>
            <p
              id={descId}
              className="mt-1 text-[0.9375rem] leading-snug text-spine-muted"
            >
              Explicaciones claras paso a paso para el día a día de tu negocio.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar guía de ayuda"
            className="ui-press touch-target inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-subtle bg-surface text-primary hover:bg-subtle"
          >
            <CloseIcon size={18} />
          </button>
        </div>

        {/* Selector de las 4 guías */}
        <div className="border-b border-subtle bg-subtle px-4 py-3 sm:px-6">
          <div
            role="group"
            aria-label="Temas de ayuda paso a paso"
            className="grid grid-cols-2 gap-2 sm:grid-cols-4"
          >
            {HELP_GUIDES.map((guide) => {
              const isSelected = guide.id === activeGuide.id;
              return (
                <button
                  key={guide.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setActiveTopic(guide.id)}
                  className={`ui-press touch-target inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-center text-[0.8125rem] font-semibold leading-tight sm:text-[0.875rem] ${
                    isSelected
                      ? "border-accent bg-accent text-accent-contrast"
                      : "border-strong bg-surface text-primary hover:border-accent"
                  }`}
                >
                  <TopicIcon topicId={guide.id} />
                  <span>{guide.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Contenido de la guía activa */}
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          <article aria-label={activeGuide.title} className="flex flex-col gap-4">
            <div>
              <h3 className="text-[1.1875rem] font-semibold leading-snug text-primary">
                {activeGuide.title}
              </h3>
              <p className="mt-1.5 max-w-[62ch] text-[0.9375rem] leading-[1.55] text-muted">
                {activeGuide.summary}
              </p>
            </div>

            <ol className="flex flex-col gap-3">
              {activeGuide.steps.map((stepText, index) => (
                <li
                  key={stepText}
                  className="flex items-start gap-3.5 rounded-xl border border-subtle bg-subtle p-3.5"
                >
                  <span className="tabular-nums inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-accent text-[0.875rem] font-bold text-accent-contrast">
                    {index + 1}
                  </span>
                  <p className="pt-0.5 text-[0.9375rem] leading-[1.5] text-primary">
                    {stepText}
                  </p>
                </li>
              ))}
            </ol>

            <div className="rounded-xl border border-subtle bg-accent-soft px-4 py-3 text-[0.875rem] leading-[1.5] text-primary">
              <strong className="font-semibold text-accent">Consejo: </strong>
              <span>{activeGuide.tip}</span>
            </div>
          </article>
        </div>

        {/* Pie del diálogo */}
        <div className="flex items-center justify-end border-t border-subtle bg-surface px-5 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="ui-press touch-target inline-flex min-h-[44px] items-center justify-center rounded-xl bg-accent px-5 py-2.5 text-[0.9375rem] font-semibold text-accent-contrast hover:bg-accent-hover"
          >
            Entendido
          </button>
        </div>
      </div>
    </dialog>
  );
}
