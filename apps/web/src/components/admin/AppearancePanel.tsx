"use client";

import {
  updateTenantAppearanceInputSchema,
  type PublicTenantResponse
} from "@agenda-core/api";
import {
  DEFAULT_COLOR_MODE,
  DEFAULT_THEME_ID,
  getThemeDefinition,
  type ColorMode,
  type ThemeId
} from "@agenda-core/core";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useTheme } from "../theme/ThemeProvider";
import { ThemeSwitcher } from "../theme/ThemeSwitcher";
import { parseApiErrorMessage } from "./admin-format";
import {
  AlertCircleIcon,
  CheckCircleIcon,
  CopyIcon,
  ExternalLinkIcon,
  LinkShareIcon,
  PaletteIcon
} from "./admin-icons";
import { InlineHelpButton, type AdminHelpTopicId } from "./AdminHelpDialog";

export interface AppearancePanelProps {
  readonly tenant: PublicTenantResponse;
  readonly savedThemeId: ThemeId;
  readonly savedColorMode: ColorMode;
  readonly onAppearanceSaved: (themeId: ThemeId, colorMode: ColorMode) => void;
  readonly onOpenHelp: (topic: AdminHelpTopicId) => void;
  readonly onAnnounce: (message: string) => void;
}

export function AppearancePanel({
  tenant,
  savedThemeId,
  savedColorMode,
  onAppearanceSaved,
  onOpenHelp,
  onAnnounce
}: AppearancePanelProps) {
  const { applyTenantDefault } = useTheme();

  const [draftThemeId, setDraftThemeId] = useState<ThemeId>(
    savedThemeId ?? DEFAULT_THEME_ID
  );
  const [draftColorMode, setDraftColorMode] = useState<ColorMode>(
    savedColorMode ?? DEFAULT_COLOR_MODE
  );

  const [originUrl, setOriginUrl] = useState<string>("");
  const [copiedMode, setCopiedMode] = useState<"url" | "message" | null>(null);

  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  useEffect(() => {
    setDraftThemeId(savedThemeId);
    setDraftColorMode(savedColorMode);
  }, [savedColorMode, savedThemeId]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOriginUrl(window.location.origin);
    }
  }, []);

  const publicPath = `/${tenant.slug}`;
  const fullPublicUrl = originUrl ? `${originUrl}${publicPath}` : publicPath;
  const whatsappMessage = `Hola, aquí puedes consultar horarios libres y apartar tu cita en ${tenant.name}: ${fullPublicUrl}`;

  const handleCopy = async (kind: "url" | "message") => {
    const textToCopy = kind === "url" ? fullPublicUrl : whatsappMessage;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopiedMode(kind);
      const feedback =
        kind === "url"
          ? "Enlace público copiado al portapapeles."
          : "Mensaje para WhatsApp copiado al portapapeles.";
      onAnnounce(feedback);
      window.setTimeout(() => {
        setCopiedMode((current) => (current === kind ? null : current));
      }, 2600);
    } catch {
      onAnnounce("No pudimos copiar automáticamente. Selecciona el enlace y cópialo.");
    }
  };

  const handleSaveAppearance = async () => {
    setSaveError(null);
    setSaveNotice(null);

    const parsed = updateTenantAppearanceInputSchema.safeParse({
      themeId: draftThemeId,
      colorMode: draftColorMode
    });

    if (!parsed.success) {
      setSaveError(
        parsed.error.issues[0]?.message ??
          "Selecciona una paleta y modo de luz válidos."
      );
      return;
    }

    setIsSaving(true);

    try {
      const response = await fetch(
        `/api/admin/tenants/${encodeURIComponent(tenant.slug)}/appearance`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(parsed.data)
        }
      );

      const rawJson: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        setSaveError(
          parseApiErrorMessage(
            rawJson,
            "No pudimos guardar la apariencia del negocio en este momento."
          )
        );
        return;
      }

      applyTenantDefault(parsed.data.themeId, parsed.data.colorMode, {
        force: true,
        persist: true
      });
      onAppearanceSaved(parsed.data.themeId, parsed.data.colorMode);

      const themeDef = getThemeDefinition(parsed.data.themeId);
      const notice = `Apariencia guardada: paleta "${themeDef.name}" aplicada a la página pública y al panel de ${tenant.name}.`;
      setSaveNotice(notice);
      onAnnounce(notice);
    } catch {
      setSaveError(
        "No pudimos conectar con el servidor para guardar la apariencia."
      );
    } finally {
      setIsSaving(false);
    }
  };

  const hasUnsavedChanges =
    draftThemeId !== savedThemeId || draftColorMode !== savedColorMode;

  return (
    <div className="flex flex-col gap-6">
      {/* Cabecera editorial de la pestaña */}
      <div className="relative overflow-hidden rounded-2xl border border-subtle bg-surface p-5 sm:p-6">
        <svg
          width="24"
          height="34"
          viewBox="0 0 24 34"
          fill="none"
          aria-hidden="true"
          focusable="false"
          className="pointer-events-none absolute right-5 top-0 hidden sm:block"
        >
          <path d="M2 0H22V31L12 24.5L2 31V0Z" fill="var(--marker)" />
        </svg>

        <div className="flex flex-wrap items-start justify-between gap-3 sm:pr-8">
          <div>
            <h2 className="font-serif text-[1.625rem] leading-[1.15] text-primary sm:text-[1.875rem]">
              Apariencia y enlace para clientes
            </h2>
            <p className="mt-1.5 max-w-[62ch] text-[0.9375rem] leading-[1.55] text-muted">
              Comparte tu dirección pública de reservas por WhatsApp y elige los
              colores con los que tus clientes verán tu cuaderno de citas.
            </p>
          </div>

          <InlineHelpButton
            label="Cómo compartir tu enlace por WhatsApp"
            onClick={() => onOpenHelp("share-whatsapp")}
          />
        </div>
      </div>

      {/* Tarjeta: Copiar enlace para WhatsApp */}
      <section
        aria-labelledby="appearance-whatsapp-link-heading"
        className="flex flex-col gap-4 rounded-2xl border border-subtle bg-surface p-5 sm:p-6"
      >
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
            <LinkShareIcon size={20} />
          </span>
          <div>
            <h3
              id="appearance-whatsapp-link-heading"
              className="text-[1.25rem] font-semibold leading-[1.3] text-primary"
            >
              Copiar enlace para WhatsApp
            </h3>
            <p className="mt-0.5 max-w-[60ch] text-[0.9375rem] text-muted">
              Pega este enlace en tu perfil de WhatsApp Business, estados o
              mensajes directos para que tus clientes reserven solos sin esperar
              respuesta.
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-3 rounded-xl border border-subtle bg-subtle p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <span className="block text-[0.75rem] font-semibold text-muted">
              Dirección pública de {tenant.name}
            </span>
            <p className="mt-0.5 truncate font-mono text-[0.9375rem] font-semibold text-primary">
              {fullPublicUrl}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopy("url")}
              className="ui-press touch-target inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-[0.9375rem] font-semibold text-accent-contrast hover:bg-accent-hover"
            >
              {copiedMode === "url" ? (
                <CheckCircleIcon size={17} />
              ) : (
                <CopyIcon size={17} />
              )}
              <span>
                {copiedMode === "url" ? "Enlace copiado" : "Copiar enlace"}
              </span>
            </button>

            <Link
              href={publicPath}
              className="ui-press touch-target inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-strong bg-surface px-3.5 py-2.5 text-[0.9375rem] font-medium text-primary hover:bg-subtle"
            >
              <ExternalLinkIcon size={16} />
              <span>Abrir página</span>
            </Link>
          </div>
        </div>

        <div className="flex flex-col gap-3 rounded-xl border border-subtle bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-[58ch] text-[0.875rem] leading-[1.5] text-muted">
            <strong className="font-semibold text-primary">
              Mensaje listo para enviar:{" "}
            </strong>
            {whatsappMessage}
          </p>
          <button
            type="button"
            onClick={() => void handleCopy("message")}
            className="ui-press touch-target inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl border border-strong bg-surface px-3.5 py-2 text-[0.875rem] font-semibold text-primary hover:border-accent hover:bg-accent-soft"
          >
            {copiedMode === "message" ? (
              <CheckCircleIcon size={16} className="text-accent" />
            ) : (
              <CopyIcon size={16} className="text-accent" />
            )}
            <span>
              {copiedMode === "message"
                ? "Mensaje copiado"
                : "Copiar mensaje con enlace"}
            </span>
          </button>
        </div>
      </section>

      {/* Tarjeta: Paleta y modo de luz del negocio */}
      <section
        aria-labelledby="appearance-theme-heading"
        className="flex flex-col gap-5 rounded-2xl border border-subtle bg-surface p-5 sm:p-6"
      >
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
            <PaletteIcon size={20} />
          </span>
          <div>
            <h3
              id="appearance-theme-heading"
              className="text-[1.25rem] font-semibold leading-[1.3] text-primary"
            >
              Paleta de colores y modo de luz
            </h3>
            <p className="mt-0.5 max-w-[60ch] text-[0.9375rem] text-muted">
              Al elegir una opción verás una vista previa inmediata aquí mismo.
              Pulsa Guardar apariencia del negocio para dejarla fija para tus
              clientes en {publicPath}.
            </p>
          </div>
        </div>

        {saveError ? (
          <div
            role="alert"
            className="ui-reveal flex items-start gap-3 rounded-xl border border-state-conflict-border bg-state-conflict-bg px-4 py-3 text-[0.9375rem] text-state-conflict"
          >
            <AlertCircleIcon size={18} className="mt-0.5 shrink-0" />
            <span>{saveError}</span>
          </div>
        ) : null}

        {saveNotice ? (
          <div className="ui-reveal flex items-start gap-3 rounded-xl border border-state-success-border bg-state-success-bg px-4 py-3 text-[0.9375rem] text-state-success">
            <CheckCircleIcon size={18} className="mt-0.5 shrink-0" />
            <span>{saveNotice}</span>
          </div>
        ) : null}

        <ThemeSwitcher
          variant="inline"
          themeId={draftThemeId}
          colorMode={draftColorMode}
          onThemeChange={(nextTheme) => {
            setDraftThemeId(nextTheme);
            setSaveNotice(null);
            setSaveError(null);
          }}
          onColorModeChange={(nextMode) => {
            setDraftColorMode(nextMode);
            setSaveNotice(null);
            setSaveError(null);
          }}
        />

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-subtle pt-4">
          <span className="text-[0.875rem] text-muted">
            {hasUnsavedChanges
              ? "Tienes cambios de apariencia listos para guardar."
              : "La apariencia actual coincide con la guardada para tu negocio."}
          </span>

          <button
            type="button"
            disabled={isSaving}
            onClick={() => void handleSaveAppearance()}
            className="ui-press touch-target inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-base font-semibold text-accent-contrast hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
          >
            <CheckCircleIcon size={18} />
            <span>
              {isSaving
                ? "Guardando apariencia..."
                : "Guardar apariencia del negocio"}
            </span>
          </button>
        </div>
      </section>
    </div>
  );
}
