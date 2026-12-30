import type { SVGProps } from "react";

export interface BookingIconProps extends SVGProps<SVGSVGElement> {
  readonly size?: number;
}

function baseIconProps(
  size: number,
  props: SVGProps<SVGSVGElement>
): SVGProps<SVGSVGElement> {
  return {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.75,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true,
    focusable: "false",
    ...props
  };
}

export function CalendarIcon({ size = 18, ...props }: BookingIconProps) {
  return (
    <svg {...baseIconProps(size, props)}>
      <rect x="3.5" y="4.5" width="17" height="16" rx="2.5" />
      <path d="M8 2.75v3.5" />
      <path d="M16 2.75v3.5" />
      <path d="M3.5 9.5h17" />
    </svg>
  );
}

export function ClockIcon({ size = 18, ...props }: BookingIconProps) {
  return (
    <svg {...baseIconProps(size, props)}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5v4.75l3.25 1.75" />
    </svg>
  );
}

export function CheckCircleIcon({ size = 18, ...props }: BookingIconProps) {
  return (
    <svg {...baseIconProps(size, props)}>
      <circle cx="12" cy="12" r="8.75" />
      <path d="M8.5 12.25l2.35 2.35 4.9-5.1" />
    </svg>
  );
}

export function AlertCircleIcon({ size = 18, ...props }: BookingIconProps) {
  return (
    <svg {...baseIconProps(size, props)}>
      <circle cx="12" cy="12" r="8.75" />
      <path d="M12 8v4.5" />
      <path d="M12 16h.01" />
    </svg>
  );
}

export function UserIcon({ size = 18, ...props }: BookingIconProps) {
  return (
    <svg {...baseIconProps(size, props)}>
      <circle cx="12" cy="8.25" r="3.5" />
      <path d="M5.5 19.25c1.35-2.9 3.65-4.25 6.5-4.25s5.15 1.35 6.5 4.25" />
    </svg>
  );
}

export function UsersGroupIcon({ size = 18, ...props }: BookingIconProps) {
  return (
    <svg {...baseIconProps(size, props)}>
      <circle cx="9" cy="8.5" r="3" />
      <path d="M3.75 18.75c1.1-2.45 2.95-3.65 5.25-3.65s4.15 1.2 5.25 3.65" />
      <circle cx="16.5" cy="9.25" r="2.35" />
      <path d="M15.75 15.35c1.85.2 3.35 1.25 4.25 3.4" />
    </svg>
  );
}

export function HelpCircleIcon({ size = 18, ...props }: BookingIconProps) {
  return (
    <svg {...baseIconProps(size, props)}>
      <circle cx="12" cy="12" r="8.75" />
      <path d="M9.65 9.35a2.45 2.45 0 0 1 4.75.8c0 1.65-2.4 2.15-2.4 3.45" />
      <path d="M12 16.85h.01" />
    </svg>
  );
}

export function CloseIcon({ size = 18, ...props }: BookingIconProps) {
  return (
    <svg {...baseIconProps(size, props)}>
      <path d="M6.75 6.75l10.5 10.5" />
      <path d="M17.25 6.75L6.75 17.25" />
    </svg>
  );
}

export function ChevronLeftIcon({ size = 18, ...props }: BookingIconProps) {
  return (
    <svg {...baseIconProps(size, props)}>
      <path d="M14.5 6.5L9 12l5.5 5.5" />
    </svg>
  );
}

export function ChevronRightIcon({ size = 18, ...props }: BookingIconProps) {
  return (
    <svg {...baseIconProps(size, props)}>
      <path d="M9.5 6.5L15 12l-5.5 5.5" />
    </svg>
  );
}

export function ChevronDownIcon({ size = 18, ...props }: BookingIconProps) {
  return (
    <svg {...baseIconProps(size, props)}>
      <path d="M6.5 9.5L12 15l5.5-5.5" />
    </svg>
  );
}

export function RefreshIcon({ size = 18, ...props }: BookingIconProps) {
  return (
    <svg {...baseIconProps(size, props)}>
      <path d="M20 11a8 8 0 0 0-14.3-4.9L4 7.75" />
      <path d="M4 4v3.75h3.75" />
      <path d="M4 13a8 8 0 0 0 14.3 4.9L20 16.25" />
      <path d="M20 20v-3.75h-3.75" />
    </svg>
  );
}
