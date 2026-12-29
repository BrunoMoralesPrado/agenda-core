import type { SVGProps } from "react";
import type { BookingIconProps } from "../booking/icons";

export {
  AlertCircleIcon,
  CalendarIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  RefreshIcon,
  UserIcon
} from "../booking/icons";

function baseAdminIconProps(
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

export function LockIcon({ size = 18, ...props }: BookingIconProps) {
  return (
    <svg {...baseAdminIconProps(size, props)}>
      <rect x="4.5" y="10.5" width="15" height="10" rx="2.25" />
      <path d="M8 10.5V7.75a4 4 0 0 1 8 0v2.75" />
    </svg>
  );
}

export function ExternalLinkIcon({ size = 18, ...props }: BookingIconProps) {
  return (
    <svg {...baseAdminIconProps(size, props)}>
      <path d="M14 4.5h5.5V10" />
      <path d="M19.5 4.5L11 13" />
      <path d="M18.5 14v4a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 18V7A1.5 1.5 0 0 1 6 5.5h4" />
    </svg>
  );
}

export function LogOutIcon({ size = 18, ...props }: BookingIconProps) {
  return (
    <svg {...baseAdminIconProps(size, props)}>
      <path d="M10 4.5H6.25A1.75 1.75 0 0 0 4.5 6.25v11.5c0 .97.78 1.75 1.75 1.75H10" />
      <path d="M15.25 16.25L19.5 12l-4.25-4.25" />
      <path d="M19.5 12H9.5" />
    </svg>
  );
}

export function PlusIcon({ size = 18, ...props }: BookingIconProps) {
  return (
    <svg {...baseAdminIconProps(size, props)}>
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </svg>
  );
}

export function EditIcon({ size = 18, ...props }: BookingIconProps) {
  return (
    <svg {...baseAdminIconProps(size, props)}>
      <path d="M15.75 4.75l3.5 3.5L8 19.5H4.5V16L15.75 4.75z" />
    </svg>
  );
}

export function TrashIcon({ size = 18, ...props }: BookingIconProps) {
  return (
    <svg {...baseAdminIconProps(size, props)}>
      <path d="M4.5 7h15" />
      <path d="M9.5 7V4.75h5V7" />
      <path d="M6.75 7l.85 12a1.5 1.5 0 0 0 1.5 1.4h5.8a1.5 1.5 0 0 0 1.5-1.4l.85-12" />
      <path d="M10.25 11v5" />
      <path d="M13.75 11v5" />
    </svg>
  );
}

export function LayersIcon({ size = 18, ...props }: BookingIconProps) {
  return (
    <svg {...baseAdminIconProps(size, props)}>
      <path d="M12 3.75L3.75 8.25 12 12.75l8.25-4.5L12 3.75z" />
      <path d="M3.75 12.25L12 16.75l8.25-4.5" />
      <path d="M3.75 16.25L12 20.75l8.25-4.5" />
    </svg>
  );
}

export function BanIcon({ size = 18, ...props }: BookingIconProps) {
  return (
    <svg {...baseAdminIconProps(size, props)}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M6.1 6.1l11.8 11.8" />
    </svg>
  );
}
