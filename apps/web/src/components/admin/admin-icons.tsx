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

export function ShieldDevicesIcon({ size = 18, ...props }: BookingIconProps) {
  return (
    <svg {...baseAdminIconProps(size, props)}>
      <path d="M12 3.5L5 6.5v5.25c0 4.4 2.95 7.9 7 9.25 4.05-1.35 7-4.85 7-9.25V6.5l-7-3z" />
      <path d="M9.5 12l1.75 1.75 3.5-3.5" />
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

export function PaletteIcon({ size = 18, ...props }: BookingIconProps) {
  return (
    <svg {...baseAdminIconProps(size, props)}>
      <path d="M12 3.5a8.5 8.5 0 0 0-8.5 8.5c0 4.7 3.8 8.5 8.5 8.5 1.4 0 2.5-1.1 2.5-2.5 0-.65-.25-1.22-.65-1.66-.38-.42-.6-.95-.6-1.52 0-1.28 1.04-2.32 2.32-2.32H17c1.93 0 3.5-1.57 3.5-3.5 0-3.04-3.8-5.5-8.5-5.5z" />
      <circle cx="8" cy="10.5" r="1" fill="currentColor" />
      <circle cx="11.25" cy="7.75" r="1" fill="currentColor" />
      <circle cx="15.25" cy="8.75" r="1" fill="currentColor" />
      <circle cx="8.25" cy="14.5" r="1" fill="currentColor" />
    </svg>
  );
}

export function HelpCircleIcon({ size = 18, ...props }: BookingIconProps) {
  return (
    <svg {...baseAdminIconProps(size, props)}>
      <circle cx="12" cy="12" r="8.75" />
      <path d="M9.65 9.35a2.4 2.4 0 0 1 4.65.8c0 1.55-2.3 2.1-2.3 3.35" />
      <circle cx="12" cy="16.85" r="0.65" fill="currentColor" />
    </svg>
  );
}

export function CopyIcon({ size = 18, ...props }: BookingIconProps) {
  return (
    <svg {...baseAdminIconProps(size, props)}>
      <rect x="8.5" y="8.5" width="11" height="11" rx="2" />
      <path d="M5.5 15.5h-1a1.5 1.5 0 0 1-1.5-1.5V5.5A1.5 1.5 0 0 1 4.5 4h8.5a1.5 1.5 0 0 1 1.5 1.5v1" />
    </svg>
  );
}

export function LinkShareIcon({ size = 18, ...props }: BookingIconProps) {
  return (
    <svg {...baseAdminIconProps(size, props)}>
      <path d="M10 14a3.5 3.5 0 0 0 5 0l3-3a3.5 3.5 0 0 0-5-5l-1.25 1.25" />
      <path d="M14 10a3.5 3.5 0 0 0-5 0l-3 3a3.5 3.5 0 0 0 5 5l1.25-1.25" />
    </svg>
  );
}

export function PhoneIcon({ size = 18, ...props }: BookingIconProps) {
  return (
    <svg {...baseAdminIconProps(size, props)}>
      <path d="M6.6 4.5h2.65l1.2 3.35-1.65 1.4a11.2 11.2 0 0 0 5.95 5.95l1.4-1.65 3.35 1.2v2.65a1.85 1.85 0 0 1-2 1.85A15.4 15.4 0 0 1 4.75 6.5a1.85 1.85 0 0 1 1.85-2z" />
    </svg>
  );
}

export function MessageCircleIcon({ size = 18, ...props }: BookingIconProps) {
  return (
    <svg {...baseAdminIconProps(size, props)} aria-hidden="true">
      <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22l5.9-2z" />
    </svg>
  );
}

export function UsersGroupIcon({ size = 18, ...props }: BookingIconProps) {
  return (
    <svg {...baseAdminIconProps(size, props)}>
      <circle cx="9.25" cy="8.5" r="2.75" />
      <path d="M4.25 18.25c0-2.55 2.24-4.5 5-4.5s5 1.95 5 4.5" />
      <path d="M15.25 6.1a2.5 2.5 0 0 1 0 4.8" />
      <path d="M17.25 14.15c1.5.52 2.5 1.72 2.5 3.35" />
    </svg>
  );
}

export function CloseIcon({ size = 18, ...props }: BookingIconProps) {
  return (
    <svg {...baseAdminIconProps(size, props)}>
      <path d="M6.5 6.5l11 11" />
      <path d="M17.5 6.5l-11 11" />
    </svg>
  );
}

export function NotebookBookmarkIcon({ size = 18, ...props }: BookingIconProps) {
  return (
    <svg {...baseAdminIconProps(size, props)}>
      <rect x="4.5" y="3.75" width="15" height="16.5" rx="2.25" />
      <path d="M8.5 3.75v16.5" />
      <path d="M13 3.75v6.5l2-1.5 2 1.5v-6.5" />
    </svg>
  );
}
