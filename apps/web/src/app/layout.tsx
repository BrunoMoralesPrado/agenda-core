import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap"
});

export const metadata: Metadata = {
  title: {
    default: "Agenda Core — Reservas en línea",
    template: "%s — Agenda Core"
  },
  description:
    "Consulta horarios disponibles en tiempo real y confirma tu cita o sesión desde el celular sin esperas."
};

export default function RootLayout({
  children
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html lang="es" className={plusJakartaSans.variable}>
      <body className="min-h-dvh bg-canvas font-sans text-primary antialiased">
        {children}
      </body>
    </html>
  );
}
