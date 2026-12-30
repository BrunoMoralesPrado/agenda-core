export type BusinessNicheKind = "fitness" | "clinic" | "salon" | "group";

export function BusinessNicheIcon({
  kind,
  size = 22
}: {
  readonly kind: BusinessNicheKind;
  readonly size?: number;
}) {
  if (kind === "fitness") {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        <path d="M6.5 6.5v11" />
        <path d="M17.5 6.5v11" />
        <path d="M3.5 9v6" />
        <path d="M20.5 9v6" />
        <path d="M6.5 12h11" />
      </svg>
    );
  }

  if (kind === "clinic") {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        <rect x="3.5" y="4.5" width="17" height="16" rx="2.5" />
        <path d="M8 2.75v3.5" />
        <path d="M16 2.75v3.5" />
        <path d="M3.5 9.5h17" />
        <path d="M12 12.75v4.5" />
        <path d="M9.75 15h4.5" />
      </svg>
    );
  }

  if (kind === "salon") {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        <circle cx="6.5" cy="6.5" r="2.5" />
        <circle cx="6.5" cy="17.5" r="2.5" />
        <path d="M8.6 8.1L19.5 19" />
        <path d="M19.5 5L8.6 15.9" />
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="9" cy="8" r="3" />
      <path d="M3.75 18.5c0-2.7 2.35-4.75 5.25-4.75s5.25 2.05 5.25 4.75" />
      <circle cx="16.75" cy="9" r="2.25" />
      <path d="M16.25 14.25c2.2.2 3.95 1.85 3.95 4.1" />
    </svg>
  );
}

/**
 * Ilustración editorial 1: Hoja abierta de agenda física con lomo, renglones y listón.
 */
export function AgendaPageIllustration({
  className = ""
}: {
  readonly className?: string;
}) {
  return (
    <svg
      viewBox="0 0 240 156"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <rect
        x="16"
        y="14"
        width="208"
        height="128"
        rx="14"
        fill="var(--bg-surface)"
        stroke="var(--border-subtle)"
        strokeWidth="1.5"
      />
      <path
        d="M16 28C16 20.268 22.268 14 30 14H52V142H30C22.268 142 16 135.732 16 128V28Z"
        fill="var(--bg-spine)"
      />
      <path
        d="M34 36V46M34 73V83M34 110V120"
        stroke="var(--text-spine-muted)"
        strokeWidth="2"
        strokeLinecap="round"
        opacity="0.7"
      />
      <path
        d="M182 14V44L174 51L179.5 56.5L193 43"
        stroke="var(--marker)"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        x="68"
        y="30"
        width="56"
        height="8"
        rx="4"
        fill="var(--text-primary)"
        opacity="0.82"
      />
      <rect
        x="68"
        y="52"
        width="136"
        height="24"
        rx="7"
        fill="var(--accent-soft)"
        stroke="var(--accent)"
        strokeWidth="1.25"
      />
      <circle cx="80" cy="64" r="3.5" fill="var(--accent)" />
      <path
        d="M91 64H158"
        stroke="var(--text-primary)"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <rect
        x="68"
        y="86"
        width="136"
        height="20"
        rx="6"
        fill="var(--bg-subtle)"
      />
      <path
        d="M80 96H142"
        stroke="var(--text-muted)"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <path
        d="M68 120H174"
        stroke="var(--border-subtle)"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Ilustración editorial 2: Tarjeta de aviso y confirmación directa por WhatsApp.
 */
export function WhatsAppReminderIllustration({
  className = ""
}: {
  readonly className?: string;
}) {
  return (
    <svg
      viewBox="0 0 240 144"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <rect
        x="18"
        y="14"
        width="204"
        height="116"
        rx="16"
        fill="var(--bg-subtle)"
        stroke="var(--border-subtle)"
        strokeWidth="1.5"
      />
      {/* Burbuja de mensaje con ficha de cita */}
      <path
        d="M40 34C40 28.4772 44.4772 24 50 24H188C193.523 24 198 28.4772 198 34V88C198 93.5228 193.523 98 188 98H56L40 110V34Z"
        fill="var(--bg-surface)"
        stroke="var(--border-subtle)"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <rect
        x="54"
        y="38"
        width="34"
        height="34"
        rx="8"
        fill="var(--bg-spine)"
      />
      <path
        d="M64 55.5L69 60.5L79 49.5"
        stroke="var(--marker)"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M100 45H174"
        stroke="var(--text-primary)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M100 57H154"
        stroke="var(--text-muted)"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <rect
        x="100"
        y="67"
        width="68"
        height="17"
        rx="8.5"
        fill="var(--state-success-bg)"
        stroke="var(--state-success-border)"
        strokeWidth="1.2"
      />
      <circle cx="110" cy="75.5" r="3" fill="var(--state-success)" />
      <path
        d="M119 75.5H157"
        stroke="var(--state-success)"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Ilustración editorial 3: Instalación directa en la pantalla de inicio del teléfono.
 */
export function MobileInstallIllustration({
  className = ""
}: {
  readonly className?: string;
}) {
  return (
    <svg
      viewBox="0 0 200 168"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      {/* Silueta sobria de teléfono */}
      <rect
        x="46"
        y="10"
        width="108"
        height="148"
        rx="20"
        fill="var(--bg-surface)"
        stroke="var(--border-strong)"
        strokeWidth="1.5"
      />
      <rect
        x="84"
        y="20"
        width="32"
        height="4"
        rx="2"
        fill="var(--border-subtle)"
      />
      {/* Cuadrícula de iconos con Agenda Core destacado */}
      <rect
        x="64"
        y="38"
        width="30"
        height="30"
        rx="8"
        fill="var(--bg-subtle)"
      />
      <rect
        x="106"
        y="38"
        width="30"
        height="30"
        rx="8"
        fill="var(--bg-spine)"
      />
      <path
        d="M116 43.5H129C130.657 43.5 132 44.8431 132 46.5V59.5C132 61.1569 130.657 62.5 129 62.5H116V43.5Z"
        fill="var(--bg-surface)"
      />
      <path
        d="M124.5 38V48.5L122 51L124 53L129 48"
        stroke="var(--marker)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        x="64"
        y="80"
        width="30"
        height="30"
        rx="8"
        fill="var(--bg-subtle)"
      />
      <rect
        x="106"
        y="80"
        width="30"
        height="30"
        rx="8"
        fill="var(--bg-subtle)"
      />
      {/* Barra inferior de acceso rápido */}
      <rect
        x="62"
        y="124"
        width="76"
        height="20"
        rx="10"
        fill="var(--accent-soft)"
        stroke="var(--accent)"
        strokeWidth="1.2"
      />
      <path
        d="M84 134H116"
        stroke="var(--accent)"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Ilustración editorial 4: Resguardo contra citas encimadas en el mismo horario.
 */
export function ConflictGuardIllustration({
  className = ""
}: {
  readonly className?: string;
}) {
  return (
    <svg
      viewBox="0 0 240 136"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      {/* Bloque 11:00 asegurado */}
      <rect
        x="20"
        y="22"
        width="200"
        height="42"
        rx="10"
        fill="var(--bg-surface)"
        stroke="var(--border-subtle)"
        strokeWidth="1.25"
      />
      <rect
        x="32"
        y="33"
        width="44"
        height="20"
        rx="6"
        fill="var(--bg-spine)"
      />
      <path
        d="M42 43H66"
        stroke="var(--text-spine)"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M88 43H164"
        stroke="var(--text-primary)"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="196" cy="43" r="10" fill="var(--accent-soft)" />
      <path
        d="M191.5 43.2L194.6 46.3L201 39.8"
        stroke="var(--accent)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Flecha de desvío limpio al siguiente hueco libre */}
      <path
        d="M54 66V88C54 92.4183 57.5817 96 62 96H76"
        stroke="var(--marker)"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M72 91.5L77.5 96L72 100.5"
        stroke="var(--marker)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Bloque 12:00 sugerido al segundo cliente sin perder sus datos */}
      <rect
        x="86"
        y="76"
        width="134"
        height="40"
        rx="10"
        fill="var(--bg-surface)"
        stroke="var(--marker)"
        strokeWidth="1.4"
      />
      <path
        d="M100 96H182"
        stroke="var(--text-primary)"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="200" cy="96" r="4" fill="var(--marker)" />
    </svg>
  );
}
