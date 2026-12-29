export interface BrandLogoProps {
  readonly iconOnly?: boolean;
  readonly size?: "sm" | "md" | "lg";
  readonly subtitle?: string;
  readonly className?: string;
}

const ICON_DIMENSIONS: Readonly<Record<"sm" | "md" | "lg", number>> = {
  sm: 30,
  md: 36,
  lg: 44
};

const WORDMARK_CLASSES: Readonly<Record<"sm" | "md" | "lg", string>> = {
  sm: "text-[1rem]",
  md: "text-[1.0625rem]",
  lg: "text-[1.25rem]"
};

/**
 * Logo #1 — "Cuaderno + Listón Marcapáginas"
 * Cuaderno de esquinas suaves con lomo encuadernado a la izquierda y un listón
 * marcapáginas superior que desciende y se pliega formando una discreta palomita.
 */
export function BrandLogo({
  iconOnly = false,
  size = "md",
  subtitle,
  className = ""
}: BrandLogoProps) {
  const px = ICON_DIMENSIONS[size];

  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <svg
        width={px}
        height={px}
        viewBox="0 0 40 40"
        fill="none"
        aria-hidden={iconOnly ? undefined : true}
        role={iconOnly ? "img" : undefined}
        aria-label={iconOnly ? "Agenda Core" : undefined}
        focusable="false"
        className="shrink-0"
      >
        {/* Base del cuaderno */}
        <rect
          x="4"
          y="3.5"
          width="32"
          height="33"
          rx="8"
          fill="var(--bg-spine, #1B4332)"
        />
        {/* Hoja interior color crema/superficie */}
        <path
          d="M13 5.5H29.5C32.2614 5.5 34 7.23858 34 10V30C34 32.7614 32.2614 34.5 29.5 34.5H13V5.5Z"
          fill="var(--bg-surface, #FCFBF8)"
        />
        {/* Costura sutil del lomo */}
        <path
          d="M13 5.5V34.5"
          stroke="var(--border-subtle, #E2E0D8)"
          strokeWidth="1.25"
        />
        <path
          d="M8.5 11.5V14.5M8.5 18.5V21.5M8.5 25.5V28.5"
          stroke="var(--text-spine-muted, #C6D5D2)"
          strokeWidth="1.4"
          strokeLinecap="round"
          opacity="0.7"
        />
        {/* Renglones discretos de agenda en la hoja */}
        <path
          d="M17 24.5H29.5M17 28.75H26"
          stroke="var(--border-strong, #7B8481)"
          strokeWidth="1.5"
          strokeLinecap="round"
          opacity="0.45"
        />
        {/* Listón marcapáginas superior que se pliega en palomita de confirmación */}
        <path
          d="M21 3.5H27.5V15.25C27.5 16.35 26.8 17.1 25.85 17.1H21V3.5Z"
          fill="var(--marker, #C9A66B)"
          opacity="0.24"
        />
        <path
          d="M24 3.5V12.5L21.1 15.3L23.15 17.35L29.25 11.25"
          stroke="var(--marker, #C9A66B)"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Punto horario confirmado */}
        <circle
          cx="17.75"
          cy="14.75"
          r="1.65"
          fill="var(--accent, #0D6E66)"
        />
      </svg>

      {iconOnly ? null : (
        <span className="flex flex-col leading-none">
          <span
            className={`font-semibold tracking-[-0.02em] text-primary ${WORDMARK_CLASSES[size]}`}
          >
            Agenda Core
          </span>
          {subtitle ? (
            <span className="mt-1 text-[0.75rem] font-normal text-muted">
              {subtitle}
            </span>
          ) : null}
        </span>
      )}
    </span>
  );
}
