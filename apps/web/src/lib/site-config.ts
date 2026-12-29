/**
 * Configuración central de identidad comercial y datos legales del titular del sitio.
 *
 * IMPORTANTE ANTES DE SALIR A PRODUCCIÓN:
 * Bruno: reemplaza los valores sintéticos `.example` y datos de demostración de abajo
 * con tu razón social o nombre completo real, domicilio fiscal completo en México,
 * correo de atención general, número real de WhatsApp y correo dedicado para solicitudes
 * de Derechos ARCO conforme a la LFPDPPP vigente (2025).
 */

export interface SiteOwnerConfig {
  readonly brandName: string;
  readonly tagline: string;
  readonly ownerName: string;
  readonly businessLocation: string;
  readonly contactEmail: string;
  readonly whatsappDisplay: string;
  readonly whatsappUrl: string;
  readonly websiteUrl: string;
  readonly githubUrl: string;
  readonly legalControllerName: string;
  readonly legalAddress: string;
  readonly arcoEmail: string;
}

export const SITE_CONFIG: SiteOwnerConfig = {
  // Nombre comercial visible en cabecera, pie de página y documentos legales
  brandName: "Agenda Core",
  // Frase principal de propuesta de valor
  tagline: "Tu agenda de siempre, ahora reservada sola por tus clientes.",
  // REEMPLAZAR EN PRODUCCIÓN: Nombre del titular o representante comercial
  ownerName: "Bruno Morales Prado — Agenda Core (Demo)",
  // REEMPLAZAR EN PRODUCCIÓN: Ciudad y entidad federativa de operación
  businessLocation: "México (datos editables en site-config.ts)",
  // REEMPLAZAR EN PRODUCCIÓN: Correo real de contacto y soporte comercial
  contactEmail: "contacto@agendacore-demo.example",
  // REEMPLAZAR EN PRODUCCIÓN: Número de WhatsApp con formato legible
  whatsappDisplay: "+52 55 0000 0000",
  // REEMPLAZAR EN PRODUCCIÓN: Enlace wa.me con código de país sin símbolos
  whatsappUrl: "https://wa.me/525500000000",
  // REEMPLAZAR EN PRODUCCIÓN: Dominio público productivo con HTTPS
  websiteUrl: "https://agendacore-demo.example",
  // Repositorio oficial o perfil público del proyecto
  githubUrl: "https://github.com/BrunoMoralesPrado/agenda-core",
  // REEMPLAZAR EN PRODUCCIÓN: Nombre completo o denominación social del Responsable (LFPDPPP)
  legalControllerName: "Bruno Morales Prado — Agenda Core (Demo)",
  // REEMPLAZAR EN PRODUCCIÓN: Domicilio completo para oír y recibir notificaciones legales y ARCO
  legalAddress: "México (datos editables en site-config.ts)",
  // REEMPLAZAR EN PRODUCCIÓN: Correo exclusivo para ejercicio de Derechos ARCO y revocación
  arcoEmail: "privacidad@agendacore-demo.example"
};
