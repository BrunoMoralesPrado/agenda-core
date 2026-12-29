import type { Metadata, Viewport } from "next";
import { Instrument_Serif, Plus_Jakarta_Sans } from "next/font/google";
import type { ReactNode } from "react";
import { ServiceWorkerRegistrar } from "@/components/pwa/ServiceWorkerRegistrar";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap"
});

const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-serif",
  display: "swap"
});

const ANTI_FOUC_SCRIPT = `(function(){try{var t=localStorage.getItem("agenda-core-theme");var m=localStorage.getItem("agenda-core-color-mode");var v={"lino-salvia":1,"niebla-pizarra":1,"piedra-pino":1,"arcilla-cacao":1,"arena-olivo":1,"marfil-marino":1,"bruma-petroleo":1,"papel-grafito":1};var r=document.documentElement;if(t&&v[t])r.setAttribute("data-theme",t);var s=window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";var c=m==="dark"||m==="light"?m:m==="system"?s:"light";r.setAttribute("data-color-mode",c);var e=document.querySelector('meta[name="color-scheme"]');if(e)e.setAttribute("content",m==="system"?"light dark":c);}catch(_){}})();`;

export const viewport: Viewport = {
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#1B4332" },
    { media: "(prefers-color-scheme: dark)", color: "#121817" }
  ]
};

export const metadata: Metadata = {
  title: {
    default: "Agenda Core — Reservas en línea para tu negocio",
    template: "%s — Agenda Core"
  },
  description:
    "Comparte tu enlace, recibe citas confirmadas al instante en tu celular y olvídate de horarios encimados.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Agenda Core"
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" }
    ],
    apple: [
      {
        url: "/icons/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png"
      }
    ]
  }
};

export default function RootLayout({
  children
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html
      lang="es"
      data-theme="lino-salvia"
      data-color-mode="light"
      suppressHydrationWarning
      className={`${plusJakartaSans.variable} ${instrumentSerif.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: ANTI_FOUC_SCRIPT }} />
      </head>
      <body className="min-h-dvh bg-canvas font-sans text-primary antialiased">
        <ThemeProvider>
          <ServiceWorkerRegistrar />
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
