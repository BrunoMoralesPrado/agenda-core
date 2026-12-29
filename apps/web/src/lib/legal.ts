import { SITE_CONFIG } from "./site-config";

export const CURRENT_LEGAL_VERSION = "2026-01";
export const CURRENT_LEGAL_EFFECTIVE_DATE = "21 de marzo de 2025 (reforma LFPDPPP) — Revisión enero de 2026";

export interface LegalSection {
  readonly id: string;
  readonly title: string;
  readonly paragraphs: readonly string[];
  readonly bullets?: readonly string[];
}

export interface SimplifiedPrivacyNotice {
  readonly heading: string;
  readonly summary: string;
  readonly points: readonly string[];
}

export function getSimplifiedPrivacyNotice(): SimplifiedPrivacyNotice {
  return {
    heading: "Aviso de privacidad simplificado",
    summary: `${SITE_CONFIG.legalControllerName}, con domicilio en ${SITE_CONFIG.legalAddress}, es Responsable del tratamiento de los datos personales que captures para abrir y administrar la cuenta de tu negocio en ${SITE_CONFIG.brandName}.`,
    points: [
      "Usamos tus datos únicamente para crear tu espacio de trabajo, autenticar tus sesiones, publicar tu agenda de reservas y dejar constancia auditable de tu aceptación legal.",
      "No utilizamos tus datos para publicidad de terceros ni vendemos directorios comerciales.",
      "En las citas de tus clientes finales, tu negocio actúa como Responsable y esta plataforma opera como Encargado; queda prohibido capturar diagnósticos, síntomas o expedientes clínicos.",
      `Puedes ejercer tus Derechos ARCO o revocar tu consentimiento escribiendo a ${SITE_CONFIG.arcoEmail}.`
    ]
  };
}

export function getPrivacySections(): readonly LegalSection[] {
  return [
    {
      id: "identidad-responsable",
      title: "1. Identidad y domicilio del Responsable",
      paragraphs: [
        `${SITE_CONFIG.legalControllerName} (en adelante, "${SITE_CONFIG.brandName}"), con domicilio para oír y recibir notificaciones en ${SITE_CONFIG.legalAddress} y correo de atención en materia de datos personales ${SITE_CONFIG.arcoEmail}, pone a tu disposición el presente Aviso de Privacidad Integral en cumplimiento de la nueva Ley Federal de Protección de Datos Personales en Posesión de los Particulares (LFPDPPP, vigente a partir del 21 de marzo de 2025) y demás disposiciones aplicables en los Estados Unidos Mexicanos.`
      ]
    },
    {
      id: "roles-responsable-encargado",
      title: "2. Diferenciación entre Responsable y Encargado",
      paragraphs: [
        "En la operación cotidiana del servicio intervienen dos ámbitos distintos de tratamiento de datos personales:"
      ],
      bullets: [
        `Datos de la cuenta del negocio (${SITE_CONFIG.brandName} como Responsable): cuando registras tu establecimiento o inicias sesión en el panel administrativo, ${SITE_CONFIG.brandName} decide sobre el resguardo de tu nombre, correo electrónico, nombre comercial, configuración horaria, credenciales cifradas y constancia de aceptación legal.`,
        `Datos de reservas de clientes finales (${SITE_CONFIG.brandName} como Encargado): respecto del nombre, número telefónico y nota general que las personas usuarias registran al apartar una cita en la página de cada negocio, el establecimiento titular de la agenda es el Responsable frente a su clientela y ${SITE_CONFIG.brandName} trata esa información únicamente por cuenta e instrucciones de dicho negocio para operar el calendario y enviar avisos de la cita.`
      ]
    },
    {
      id: "datos-recabados-prohibicion-sensibles",
      title: "3. Datos personales recabados y prohibición de datos clínicos sensibles",
      paragraphs: [
        "Para las finalidades descritas en este aviso recabamos exclusivamente datos de identificación, contacto y operación: nombre del titular o personal autorizado, correo electrónico de acceso, nombre y giro del negocio, zona horaria y, en el flujo de reservas, nombre de quien agenda, teléfono en formato internacional y motivo general breve.",
        `${SITE_CONFIG.brandName} es una herramienta de organización de horarios y cupos, no un sistema de expediente clínico electrónico. Queda estrictamente prohibido capturar datos personales sensibles, estados de salud presentes o futuros, diagnósticos médicos, síntomas, recetas, tratamientos farmacológicos o antecedentes clínicos. Los formularios cuentan con validaciones automáticas que rechazan vocabulario clínico en notas generales.`
      ]
    },
    {
      id: "finalidades-tratamiento",
      title: "4. Finalidades primarias y ausencia de finalidades secundarias publicitarias",
      paragraphs: [
        "Los datos personales recabados se destinan únicamente a finalidades primarias indispensables para prestar el servicio solicitado:"
      ],
      bullets: [
        "Crear, aislar y administrar la cuenta del negocio bajo controles de separación por establecimiento en base de datos.",
        "Autenticar el ingreso al panel administrativo mediante sesiones seguras y permitir el cierre remoto de sesiones activas.",
        "Calcular disponibilidad en tiempo real, registrar citas individuales o lugares en sesiones grupales e impedir horarios duplicados.",
        "Enviar confirmaciones, avisos de cancelación y recordatorios operativos de cita por WhatsApp cuando el negocio tenga habilitado dicho canal o facilitar el enlace directo de confirmación.",
        "Prevenir accesos automatizados abusivos y conservar evidencia auditable de la aceptación de términos y aviso de privacidad."
      ]
    },
    {
      id: "finalidades-secundarias",
      title: "5. Finalidades secundarias y transferencias",
      paragraphs: [
        `${SITE_CONFIG.brandName} no trata datos personales para finalidades secundarias de prospección comercial, perfilamiento publicitario ni venta de listas de contacto.`,
        "No realizamos transferencias de datos personales a terceros ajenos a la operación técnica del servicio, salvo requerimiento fundado y motivado de autoridad competente o la transmisión técnica indispensable hacia la interfaz oficial de WhatsApp Cloud API (Meta Platforms) exclusivamente cuando se dispara una confirmación o recordatorio de una cita registrada."
      ]
    },
    {
      id: "evidencia-consentimiento-cookies",
      title: "6. Registro auditable de consentimiento, seguridad y cookies",
      paragraphs: [
        "Al crear una cuenta y marcar de forma expresa las casillas de aceptación, el sistema guarda una constancia auditable integrada por la fecha y hora exactas de aceptación de términos y de privacidad (terms_accepted_at y privacy_accepted_at), el identificador de versión documental (legal_version), una vista previa acotada del agente de navegador y un resumen criptográfico irreversible con sal de la dirección IP (ip_hash).",
        "No almacenamos direcciones IP en texto claro dentro de las bitácoras de consentimiento ni en las cubetas de control de frecuencia. Las contraseñas se almacenan derivadas con scrypt y sal aleatoria, y las cookies utilizadas se limitan a la sesión administrativa HttpOnly (agenda_admin_session) y a la preferencia visual de paleta y modo claro u oscuro, sin rastreadores publicitarios."
      ]
    },
    {
      id: "derechos-arco-sabg",
      title: "7. Ejercicio de Derechos ARCO, revocación y autoridad competente (SABG)",
      paragraphs: [
        `En cualquier momento puedes ejercer tus derechos de Acceso, Rectificación, Cancelación u Oposición (Derechos ARCO), así como revocar tu consentimiento o solicitar la limitación del uso de tus datos, enviando una solicitud al correo ${SITE_CONFIG.arcoEmail}.`,
        "Tu solicitud deberá indicar tu nombre completo, un medio electrónico para recibir respuesta, la descripción clara de los datos respecto de los cuales buscas ejercer el derecho y la acreditación de tu identidad (o representación legal). Si eres cliente final de un negocio que utiliza la plataforma para agendar citas, también puedes dirigir tu solicitud directamente al establecimiento con el que reservaste.",
        "Comunicaremos la determinación adoptada en un plazo máximo de 20 días hábiles contados desde la recepción de la solicitud completa y, de resultar procedente, la haremos efectiva dentro de los 15 días hábiles siguientes.",
        "En caso de considerar que tu derecho a la protección de datos personales ha sido vulnerado, te informamos que conforme a la LFPDPPP vigente desde el 21 de marzo de 2025 puedes acudir ante la Secretaría Anticorrupción y Buen Gobierno (SABG), autoridad federal competente en materia de protección de datos personales en posesión de los particulares."
      ]
    },
    {
      id: "cambios-aviso",
      title: "8. Cambios al presente aviso de privacidad",
      paragraphs: [
        `Cualquier actualización sustancial a este aviso se publicará en ${SITE_CONFIG.websiteUrl}/privacidad indicando el nuevo número de versión (${CURRENT_LEGAL_VERSION} actual) y la fecha de entrada en vigor. Cuando la normativa exija recabar nuevamente tu consentimiento expreso, te lo solicitaremos al ingresar a tu panel.`
      ]
    }
  ];
}

export function getTermsSections(): readonly LegalSection[] {
  return [
    {
      id: "informacion-proveedor-aceptacion",
      title: "1. Identificación del proveedor y consentimiento electrónico",
      paragraphs: [
        `Los presentes Términos y Condiciones regulan el acceso y uso de la plataforma web ${SITE_CONFIG.brandName}, operada por ${SITE_CONFIG.legalControllerName}, con ubicación en ${SITE_CONFIG.businessLocation}, domicilio legal en ${SITE_CONFIG.legalAddress} y correo de contacto ${SITE_CONFIG.contactEmail}.`,
        "De conformidad con los artículos 80 y 89 del Código de Comercio, el artículo 76 Bis de la Ley Federal de Protección al Consumidor (LFPC) y los principios de la norma mexicana NMX-COE-001-SCFI-2018 sobre comercio electrónico, la creación de una cuenta requiere tu consentimiento previo, expreso e inequívoco otorgado mediante la marcación voluntaria de las casillas correspondientes (nunca premarcadas), quedando registrada evidencia electrónica de la versión aceptada."
      ]
    },
    {
      id: "alcance-servicio",
      title: "2. Alcance del servicio y transparencia operativa",
      paragraphs: [
        `${SITE_CONFIG.brandName} proporciona a estudios, consultorios y negocios de servicios por cita una agenda digital con enlace público propio, cálculo automático de horarios disponibles, control de cupo en sesiones grupales y panel administrativo para gestionar servicios, recursos, horarios laborales y bloqueos.`,
        "Esta plataforma actúa únicamente como infraestructura tecnológica de programación de citas. Cada negocio registrado es el único responsable de la prestación efectiva, calidad, precios informados, puntualidad, políticas comerciales y atención presencial o remota de los servicios que ofrece a su clientela."
      ]
    },
    {
      id: "reglas-reservas-cancelaciones",
      title: "3. Condiciones de reserva, confirmación y cancelación",
      paragraphs: [
        "Para garantizar claridad tanto al establecimiento como a las personas que reservan, el sistema aplica las siguientes reglas técnicas verificables:"
      ],
      bullets: [
        "Prevención estricta de horarios encimados: la base de datos bloquea en tiempo real cualquier intento de duplicar una cita individual sobre el mismo especialista o espacio, o de superar el cupo máximo de una sesión grupal.",
        "Reservas pendientes y expiración: cuando una reserva pública se registra en estado pendiente de confirmación, conserva el lugar durante la ventana temporal definida; si no se confirma dentro de ese plazo o se cancela, el horario vuelve a mostrarse libre de inmediato.",
        "Sin cargos ocultos ni cobros sorpresivos: la plataforma muestra de forma visible la duración y el precio informativo configurado por cada establecimiento antes de confirmar la solicitud de horario, sin añadir comisiones ocultas ni suscripciones forzosas."
      ]
    },
    {
      id: "whatsapp-opt-in",
      title: "4. Alcance de mensajes operativos por WhatsApp (Opt-In)",
      paragraphs: [
        "Al proporcionar su número telefónico para registrar una cita, la persona usuaria acepta recibir exclusivamente comunicaciones operativas relacionadas con esa reserva: mensaje de solicitud o confirmación, recordatorios previos (24 horas y 2 horas antes del horario apartado) y avisos de reprogramación o cancelación.",
        "Queda prohibido utilizar las herramientas de mensajería integradas para enviar cadenas promocionales no solicitadas, spam o comunicaciones ajenas a las citas agendadas. La persona destinataria puede cancelar su cita respondiendo directamente al mensaje cuando la línea automatizada esté activa o solicitando al negocio la baja de futuros avisos."
      ]
    },
    {
      id: "uso-aceptable-seguridad",
      title: "5. Obligaciones de la cuenta del negocio y uso aceptable",
      paragraphs: [
        "La persona titular de una cuenta administrativa se compromete a:"
      ],
      bullets: [
        "Proporcionar información veraz sobre su establecimiento, horarios reales de atención y precios vigentes expresados con claridad.",
        "Resguardar la confidencialidad de su contraseña, utilizar el cierre global de sesiones en caso de extravío de un dispositivo y abstenerse de compartir accesos con personas no autorizadas.",
        "Cumplir con la legislación mexicana en materia de protección de datos personales en su carácter de Responsable frente a sus propios clientes y abstenerse de ingresar diagnósticos médicos, historiales clínicos o datos sensibles en las notas de cita.",
        "No ejecutar pruebas de denegación de servicio, extracción automatizada masiva ni intentos de vulnerar el aislamiento entre cuentas de distintos negocios."
      ]
    },
    {
      id: "propiedad-intelectual-disponibilidad",
      title: "6. Propiedad intelectual, límites de frecuencia y continuidad",
      paragraphs: [
        `El código fuente, diseño visual, emblema y documentación de ${SITE_CONFIG.brandName} se encuentran protegidos por la legislación aplicable en materia de propiedad intelectual. Cada negocio conserva en todo momento la titularidad sobre su nombre comercial, catálogo y registros de agenda.`,
        "Con el fin de proteger la estabilidad del servicio frente a tráfico automatizado o intentos de fuerza bruta, las rutas de inicio de sesión, registro y creación de reservas cuentan con controles automáticos de límite de frecuencia que responden temporalmente con código HTTP 429 e indicación del tiempo de espera (Retry-After) sin afectar el uso humano normal."
      ]
    },
    {
      id: "equilibrio-contractual-jurisdiccion",
      title: "7. Ausencia de cláusulas abusivas, atención de dudas y jurisdicción",
      paragraphs: [
        "Ninguna disposición de estos términos podrá interpretarse para limitar derechos irrenunciables reconocidos por la Ley Federal de Protección al Consumidor ni para imponer prestaciones desproporcionadas o renuncias anticipadas de derechos.",
        `Para cualquier aclaración, soporte técnico o reclamación relacionada con la plataforma, puedes comunicarte a ${SITE_CONFIG.contactEmail}. Las partes se someten a las leyes vigentes en los Estados Unidos Mexicanos, dejando expresamente a salvo la competencia de la Procuraduría Federal del Consumidor (PROFECO) en la esfera administrativa para conciliar cualquier controversia derivada de relaciones de consumo.`
      ]
    }
  ];
}
