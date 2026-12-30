# Sistema de Diseño — Agenda Core

Este documento define las reglas visuales, tipográficas, de identidad, de temas claro/oscuro, de aplicación instalable (PWA) y de accesibilidad para la portada comercial (`/`), el registro de negocios (`/registro`), la vista pública de reservas (`/[slug]`) y el panel operativo (`/[slug]/admin`) de **Agenda Core**.

---

## 1. Propósito e Identidad de Marca

Agenda Core lleva la claridad táctil de una libreta física de mostrador al teléfono móvil de negocios y clientes. Quien abre un enlace de reservas busca revisar horarios reales y confirmar su lugar en pocos segundos, sin distracciones ni formularios confusos.

### Símbolo Oficial: Cuaderno + Listón Marcapáginas (`BrandLogo`)
- **Construcción geométrica:** un cuaderno de esquinas redondeadas con **lomo encuadernado** a la izquierda (`--bg-spine`), hoja interior limpia (`--bg-surface`) con renglones sutiles y un **listón marcapáginas** (`--marker`) que desciende desde el borde superior y se pliega formando una discreta palomita de confirmación.
- **Adaptación cromática:** el símbolo vectorial toma dinámicamente `--bg-spine`, `--bg-surface`, `--marker` y `--accent` del tema activo, conservando identidad y contraste en cualquiera de las 16 variantes visuales.
- **Variantes:** logotipo completo con nombre tipográfico `"Agenda Core"` (`BrandLogo`) y variante compacta de símbolo (`iconOnly`) para espacios reducidos e iconos de aplicación.

---

## 2. Sistema de 8 Temas × Modo Claro y Oscuro

La interfaz soporta **8 paletas editoriales** definidas en `THEME_CATALOG` (`@agenda-core/core`), cada una calibrada tanto en **modo claro** (`color-scheme: light`) como en **modo oscuro** (`color-scheme: dark`), más sincronización automática con el sistema operativo (`system`).

En los **16 modos** resultantes (`[data-theme="<id>"][data-color-mode="light|dark"]`), el texto principal y secundario cumplen relación de contraste **WCAG AA `>= 4.5:1`** sobre `--bg-canvas` y `--bg-surface`, y los bordes de control (`--border-strong`) cumplen **`>= 3:1`**.

### Catálogo de las 8 Paletas

| ID (`data-theme`) | Nombre | Carácter visual | Lomo (Claro / Oscuro) | Acento (Claro / Oscuro) | Listón `--marker` (Claro / Oscuro) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `lino-salvia` | **Lino y salvia** | Papel cálido con verde salvia descansado (predeterminado). | `#223835` / `#263835` | `#0d6e66` / `#45b3a8` | `#c47d46` / `#d89560` |
| `niebla-pizarra` | **Niebla y pizarra** | Grises suaves y azul pizarra sobrio para consultorios. | `#23303d` / `#273442` | `#2b5b7a` / `#6aa2c6` | `#b87d4b` / `#cfa06e` |
| `piedra-pino` | **Piedra y pino** | Tonos minerales con verde bosque profundo. | `#1f3329` / `#25382e` | `#1f6346` / `#55b088` | `#b98045` / `#cf985f` |
| `arcilla-cacao` | **Arcilla y cacao** | Tierra suave y café tostado para salones y bienestar. | `#3a2922` / `#3b2c25` | `#8c4a32` / `#cf7e61` | `#c48a47` / `#d9a362` |
| `arena-olivo` | **Arena y olivo** | Crema natural y verde olivo de lectura cómoda. | `#313624` / `#313626` | `#536830` / `#8ca65b` | `#bf8343` / `#d49a5d` |
| `marfil-marino` | **Marfil y marino** | Hoja marfil con tinta azul marino clásica. | `#1b2a40` / `#253449` | `#1f4b7a` / `#72a3d8` | `#c27d44` / `#d6955e` |
| `bruma-petroleo` | **Bruma y petróleo** | Fondo fresco con azul petróleo despejado. | `#1c3338` / `#24373c` | `#175e6e` / `#52a9bb` | `#bd7e48` / `#d39763` |
| `papel-grafito` | **Papel y grafito** | Contraste editorial en tinta grafito sin distracciones. | `#252726` / `#2c2f2e` | `#383d3b` / `#9aa39f` | `#b87b44` / `#cf935c` |

### Tokens Semánticos CSS

| Token CSS | Clase Tailwind | Rol en la interfaz |
| :--- | :--- | :--- |
| `--bg-canvas` | `bg-canvas` | Lienzo general de la página (absorbe brillo excesivo en claro y evita negro puro en oscuro). |
| `--bg-surface` | `bg-surface` | Superficie principal de hojas, tarjetas, diálogos y campos de formulario. |
| `--bg-subtle` | `bg-subtle` | Superficie secundaria para agrupadores discretos, cabeceras de tabla y esqueletos. |
| `--bg-spine` | `bg-spine` | Bloque de identidad profunda (lomo del cuaderno, tarjetas ancla y acentos estructurales). |
| `--text-spine` / `--text-spine-muted` | `text-spine-ink` / `text-spine-muted` | Tinta principal y secundaria sobre superficies `--bg-spine`. |
| `--marker` | `bg-marker` / `text-marker` | Color cálido del listón marcapáginas y detalles editoriales puntuales. |
| `--border-subtle` | `border-subtle` | Borde estructural fino (`1px`) para delimitar hojas, secciones y tarjetas. |
| `--border-strong` | `border-strong` | Borde de campos `input`, `select`, `textarea` y botones secundarios (`>= 3:1`). |
| `--text-primary` / `--text-muted` | `text-primary` / `text-muted` | Tinta principal de lectura (`>= 12:1`) y metadatos secundarios (`>= 5.5:1`). |
| `--accent` / `--accent-hover` | `bg-accent` / `text-accent` | Acción primaria, indicadores activos y enlaces destacados. |
| `--accent-soft` / `--accent-contrast` | `bg-accent-soft` / `text-accent-contrast` | Fondo suave de selección y tinta de alto contraste sobre botones `--accent`. |
| `--ring-focus` | `ring-focus` | Contorno `:focus-visible` (`2px solid`, `outline-offset: 2px`). |

### Estados Transaccionales y Prevención de FOUC
- **Estados semánticos:** `--state-conflict` (`bg`, `border`, tinta) para colisiones `409 Conflict` y errores de campo; `--state-success` (`bg`, `border`, tinta) para confirmaciones y conexión SSE activa. Ambos pares ajustan luminancia en modo oscuro para mantener contraste `>= 6.5:1`.
- **Sincronización sin destellos (`ThemeProvider` + script inline):** `<head>` declara `<meta name="color-scheme" content="light dark">` y ejecuta un script síncrono mínimo antes del primer pintado que lee `localStorage` (`agenda-core-theme`, `agenda-core-color-mode`) y `prefers-color-scheme`, aplicando `data-theme` y `data-color-mode` sobre `<html>`.
- **Alcance `[data-theme]` por contenedor:** además de `:root`, los selectores `[data-theme="<id>"][data-color-mode="light|dark"]` operan sobre cualquier contenedor descendiente, permitiendo renderizar tarjetas de vista previa con paletas independientes dentro de la misma pantalla sin alterar el tema global.
- **Selector accesible siempre en portal (`ThemeSwitcher`):** ofrece variante `compact` (desplegable montado siempre mediante `createPortal` en `document.body` para evitar recortes por `backdrop-filter` o `overflow` en cabeceras fijas, con cierre por `Escape` y clic exterior) y variante `inline` (para configuración de apariencia del negocio y registro), mostrando muestra tricolor (`spine + accent + marker`) y selector de tres estados (`Claro | Oscuro | Sistema`).

---

## 3. Tipografía Editorial y Funcional

El sistema combina dos familias cargadas vía `next/font/google` con `display: "swap"`:
- **`Instrument Serif` (`--font-serif`, clase `font-serif`, peso `400` normal e itálica):** reservada para titulares editoriales de la portada comercial, encabezados de hoja de agenda (fechas protagonistas) y numerales de secuencia real.
- **`Plus Jakarta Sans` (`--font-sans`, clase `font-sans`, pesos `400`, `500`, `600` y `700`):** cuerpo de lectura, controles interactivos, tablas operativas, botones y formularios transaccionales.

### Escala y Reglas de Composición

| Nivel | Familia | Tamaño | Interlineado | Aplicación |
| :--- | :--- | :--- | :--- | :--- |
| **Titular editorial (`<h1>` portada)** | `Instrument Serif` | `2.45rem–3.55rem` | `1.06` | Propuesta principal en `/` y encabezados de hoja de agenda. |
| **Título de sección (`<h2>` portada)** | `Instrument Serif` | `2rem–2.5rem` | `1.12` | Secciones editoriales de la página comercial. |
| **Título operativo (`<h1>` vistas)** | `Plus Jakarta Sans` | `1.75rem–2rem` | `1.2` | Nombre del negocio en `/[slug]` y encabezados del panel. |
| **Subtítulo / Tarjeta (`<h3>`)** | `Plus Jakarta Sans` | `1.125rem–1.25rem` | `1.35` | Servicios, especialistas y bloques informativos. |
| **Cuerpo y campos** | `Plus Jakarta Sans` | `1rem` (`16px`) | `1.55` | Párrafos, botones y entradas `input` / `select` / `textarea`. |
| **Metadatos y notas** | `Plus Jakarta Sans` | `0.8125rem–0.9375rem` | `1.5` | Duraciones, horarios auxiliares, avisos legales y pies. |

1. **Sin antetítulos artificiales:** los encabezados abren directamente sin etiquetas decorativas en mayúsculas sostenidas encima.
2. **Cifras tabulares (`tabular-nums`):** toda hora (`09:30`), duración (`50 min`), tarifa, teléfono o contador de cupos mantiene ancho numérico constante.
3. **Medida cómoda y redacción directa:** párrafos descriptivos acotados a `46–68ch`, escritos en español cotidiano y claro, sin tecnicismos ni frases publicitarias vacías.

---

## 4. Elevación, Ilustración, Carrusel y Objetivos Táctiles

- **Elevación tonal y bordes arquitectónicos limpios:** en modo claro las superficies combinan `1px solid var(--border-subtle)` con `.surface-elevated` y atmósfera `.hero-aura` en el hero; en modo oscuro la jerarquía se apoya en **elevación tonal** (pasos calibrados de luminancia entre `--bg-canvas`, `--bg-surface` y `--bg-subtle` más resplandor superior sutil en `.surface-elevated`) en lugar de sombras negras pesadas.
- **Cero emojis:** toda la iconografía e ilustración (`AgendaIllustrations`, `BrandLogo`, iconos de controles) utiliza vectores SVG propios de trazo limpio (`stroke-width="1.75"`, `stroke-linecap="round"`, `stroke-linejoin="round"`).
- **Carrusel rotativo multi-paleta con `scroll-snap` (`BusinessShowcaseCarousel`):** presenta **5 rubros** (*Fitness*, *Consultorio*, *Salón*, *Grupales* y *Pilates*), cada uno en su propia paleta mediante `[data-theme]` por tarjeta. Incluye pestañas rápidas con barra de progreso animada `.showcase-progress-bar`, rotación automática cada `4200ms`, controles `Pausar`/`Reanudar` (`aria-pressed`), `Anterior` y `Siguiente` antes de la pista en el DOM, pausa inmediata ante `mouseenter`, `focusin`, interacción táctil (`pointerdown`/`touchstart`) o `prefers-reduced-motion: reduce`, puntos indicadores `>= 44×44px` (`aria-current="true"`) y región viva `aria-live="polite"`.
- **Objetivos táctiles (`.touch-target`):** altura mínima de `44px` a `48px` en controles interactivos y `font-size: max(16px, 1rem)` en campos de formulario para evitar zoom forzado en iOS Safari.

---

## 5. Aplicación Web Instalable (PWA)

Agenda Core puede instalarse en la pantalla de inicio de Android, iPhone, iPad y escritorio sin depender de tiendas externas:

- **Manifiesto Web (`src/app/manifest.ts`):** expone `/manifest.webmanifest` con `display: "standalone"`, `start_url: "/"`, `background_color: "#F5F2EB"`, `theme_color: "#1B4332"` e iconos PNG dedicados.
- **Juego de iconos PNG reales (`public/icons/`):** renderizados con el símbolo *Cuaderno + Listón Marcapáginas* sobre verde bosque `#1B4332`, hoja crema `#FCFBF8` y listón arena `#C9A66B`:
  - `icon-192.png` (`192×192`, `purpose: "any"`)
  - `icon-512.png` (`512×512`, `purpose: "any"`)
  - `icon-maskable-512.png` (`512×512`, `purpose: "maskable"`, con margen seguro interior del 80%)
  - `apple-touch-icon.png` (`180×180`, fondo continuo para iOS/iPadOS)
- **Service Worker seguro (`public/sw.js` + `ServiceWorkerRegistrar`):** almacena únicamente activos estáticos inmutables (`/_next/static/**`, `/icons/**`) y ofrece una pantalla HTML en español cuando falla la red al navegar sin conexión. **Nunca intercepta ni guarda en caché** rutas `/api/**`, `/admin/**`, `/[slug]/admin/**`, `/registro`, flujos SSE (`text/event-stream`) ni peticiones distintas de `GET`.
- **Botón inteligente de instalación (`InstallAppButton`):**
  - En Android / Chrome / Edge captura `beforeinstallprompt` para lanzar la instalación nativa en un toque.
  - En iOS / iPadOS Safari abre un `<dialog>` modal nativo (`showModal()`, `closedby="any"` con cierre ligero al tocar fuera) que explica en dos pasos cómo elegir *Compartir* y *Agregar a pantalla de inicio*.
  - Cuando la aplicación ya corre instalada en modo `standalone`, el control se oculta automáticamente.

---

## 6. Formularios, Movimiento, Tiempo Real y Diálogos Nativos

- **Selector internacional y validación progresiva:** `CountryCodeSelect` conserva `<select autoComplete="tel-country-code">` nativo sin emojis; `#customer-phone` filtra dígitos bajo límite ITU-T E.164 y `#customer-name` respeta composición Unicode/IME. Los errores aparecen solo tras `blur` o `submit` y se limpian al corregir.
- **Movimiento GPU-only respetuoso:** `.ui-enter`, `.ui-reveal`, `.ui-press`, `.live-dot-pulse` y `scroll-behavior: smooth` se activan únicamente bajo `@media (prefers-reduced-motion: no-preference)`, operando sobre `opacity` y `transform` (`CLS = 0`).
- **Disponibilidad SSE y recuperación ante `409 Conflict`:** `/[slug]` actualiza horarios ocupados en tiempo real mediante `EventSource` y, ante colisiones simultáneas `409`, conserva intactos los datos escritos en el formulario para elegir otro horario en un toque.
- **Diálogos modales nativos (`<dialog>`):** tanto las confirmaciones operativas (`ConfirmActionDialog`) como la guía de instalación en iOS utilizan `<dialog>` nativo abierto con `showModal()`, `closedby="any"` con respaldo de coordenadas para cierre en `::backdrop`, y `overscroll-behavior: contain` sobre `dialog:modal` y `dialog::backdrop` sin alterar el `overflow` de `<body>`.
