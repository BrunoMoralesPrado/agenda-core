# Sistema de Diseño — Agenda Core

Este documento define las reglas visuales, tipográficas, de interacción y de accesibilidad para la vista pública de reservas (`/[slug]`), la portada de demostración (`/`) y el panel operativo (`/[slug]/admin`) de **Agenda Core**.

---

## 1. Propósito y Contexto de Uso

Agenda Core es una herramienta transaccional diseñada primero para pantallas móviles. Quienes reservan suelen abrir el enlace del negocio desde su teléfono, a menudo en movimiento o bajo iluminación cambiante, con un objetivo concreto: revisar qué horarios están libres y apartar su cita en pocos segundos.

Cada decisión visual prioriza:
- **Claridad inmediata:** jerarquía limpia donde los horarios libres, la duración y el formulario destacan sin adornos innecesarios.
- **Ergonomía táctil y de teclado:** áreas de toque amplias, contraste alto y estados de foco inequívocos.
- **Honestidad ante cambios en vivo:** actualización continua de cupos y recuperación sin pérdida de datos cuando un horario se ocupa en el último instante.

---

## 2. Paleta Semántica y Contraste

La interfaz opera sobre un esquema luminoso cálido (`color-scheme: light`) que reduce la fatiga visual frente al blanco puro y separa con nitidez las tarjetas interactivas del fondo general. Todo texto de cuerpo mantiene una relación de contraste **`>= 4.5:1`** respecto a su superficie, y los bordes de controles de formulario cumplen **`>= 3:1`**.

### Superficies y Bordes

| Token CSS | Valor Hex | Rol en la interfaz |
| :--- | :--- | :--- |
| `--bg-canvas` | `#f7f6f2` | Lienzo base de la página (piedra cálido). |
| `--bg-surface` | `#ffffff` | Superficie principal de tarjetas, listas seleccionables y bloques de formulario. |
| `--bg-subtle` | `#f0eee8` | Superficie secundaria para agrupadores discretos, resúmenes y bloques de carga. |
| `--border-subtle` | `#e2e0d8` | Borde estructural fino (`1px`) para delimitar secciones y tarjetas. |
| `--border-strong` | `#858d8a` | Borde de campos `input`, `select`, `textarea` y controles no seleccionados (`3.40:1` sobre `#ffffff` y `3.15:1` sobre `#f7f6f2`). |

### Tinta y Acento

| Token CSS | Valor Hex | Contraste ref. | Rol en la interfaz |
| :--- | :--- | :--- | :--- |
| `--text-primary` | `#141918` | `> 15:1` sobre `#ffffff` / `#f7f6f2` | Títulos, etiquetas de campo, horarios activos y datos principales. |
| `--text-muted` | `#525b58` | `>= 5.9:1` sobre `#f7f6f2` (`>= 6.4:1` sobre `#ffffff`) | Descripciones breves, notas aclaratorias y metadatos secundarios. |
| `--accent` | `#0d6e66` | `>= 5.9:1` con `#ffffff` | Acción primaria (pino profundo), indicadores activos y bordes de selección. |
| `--accent-hover` | `#095650` | `> 7.5:1` con `#ffffff` | Estado `:hover` y `:active` en botones primarios. |
| `--accent-soft` | `#e9f4f2` | `> 13:1` con `#141918` | Fondo suave para el servicio u horario seleccionado y resaltado `::selection`. |
| `--accent-contrast` | `#ffffff` | `>= 5.9:1` sobre `#0d6e66` | Texto e iconos sobre botones de fondo `--accent`. |
| `--ring-focus` | `#0d6e66` | `>= 5.4:1` sobre `#f7f6f2` | Contorno `:focus-visible` para navegación con teclado. |

### Estados Transaccionales

| Estado | Texto / Icono | Fondo | Borde completo (`1px`) | Uso principal |
| :--- | :--- | :--- | :--- | :--- |
| **Conflicto / Error** | `--state-conflict` (`#b42318`) | `--state-conflict-bg` (`#fef3f2`) | `--state-conflict-border` (`#fecdca`) | Avisos `409 Conflict` cuando un horario acaba de ocuparse y errores de validación en campos. |
| **Éxito / En vivo** | `--state-success` (`#157347`) | `--state-success-bg` (`#ecf8f2`) | `--state-success-border` (`#b7e4cc`) | Confirmación de reserva completada e indicador de conexión activa en tiempo real. |

### Superficies del Navegador

Los controles nativos adoptan los mismos tokens para evitar saltos cromáticos:
- `accent-color: var(--accent)` y `caret-color: var(--accent)` en campos editables.
- Selección de texto (`::selection`) con fondo `var(--accent-soft)` y tinta `var(--text-primary)`.
- Barras de desplazamiento discretas con relación de contraste `>= 3:1` entre deslizador (`#737b78`) y riel (`var(--bg-subtle)`).

---

## 3. Tipografía y Ritmo de Lectura

Se emplea una sola familia tipográfica geométrica humanista de alta legibilidad en tamaños pequeños: **`Plus Jakarta Sans`** (pesos `400`, `500`, `600` y `700`), servida mediante `next/font/google` en la variable `--font-sans` con `display: "swap"`.

### Escala Tipográfica (`rem`, razón `1.15–1.2`)

| Nivel | Tamaño | Interlineado | Peso / Ajuste | Aplicación |
| :--- | :--- | :--- | :--- | :--- |
| **Título de página (`<h1>`)** | `1.75rem–2rem` (`28–32px`) | `1.2` | `700`, `tracking: -0.025em` | Nombre del negocio en `/[slug]` o encabezado principal de vista. |
| **Título de sección (`<h2>`)** | `1.375rem` (`22px`) | `1.3` | `600`, `tracking: -0.015em` | Pasos del flujo (servicio, fecha y horario, datos de contacto). |
| **Título de elemento (`<h3>`)** | `1.125rem` (`18px`) | `1.4` | `600` | Nombre de cada servicio, especialista o tarjeta de enlace. |
| **Cuerpo y controles** | `1rem` (`16px`) | `1.55` | `400` / `500` | Párrafos, botones y valores dentro de `input`, `select` y `textarea`. |
| **Metadatos** | `0.9375rem` (`15px`) | `1.5` | `400` / `500` | Duración del servicio, zona horaria, especialidad o subtítulo. |
| **Notas al pie** | `0.8125rem` (`13px`) | `1.45` | `400` | Avisos discretos de demostración, ayudas breves y referencias secundarias. |

### Reglas de Composición Tipográfica

1. **Sin antetítulos (*eyebrows* o *kickers*) sobre `<h1>`:** el encabezado `<h1>` abre directamente el contenido principal sin etiquetas en mayúsculas ni rótulos decorativos encima.
2. **Cifras tabulares (`tabular-nums`):** toda hora (`09:30`, `14:00`), duración (`45 min`), tarifa (`$550 MXN`), fecha numérica o contador de cupos aplica `font-variant-numeric: tabular-nums` (clase `.tabular-nums`) para alinear columnas y evitar saltos visuales al actualizar valores.
3. **Ancho de lectura controlado:** los bloques descriptivos e instrucciones mantienen una medida de **`65–75ch`** como máximo.

---

## 4. Elevación, Iconografía y Objetivos Táctiles

### Elevación y Contenedores
- **Una sola declaración de profundidad:** las superficies se separan del fondo `--bg-canvas` mediante un borde fino único (`1px solid var(--border-subtle)`). No se apilan sombras difusas pesadas encima de bordes de `1px`.
- **Radios consistentes:** contenedores y tarjetas usan radios de `12px` a `16px` (`rounded-xl` / `rounded-2xl`); controles compactos e indicadores de estado emplean bordes redondeados proporcionales (`rounded-lg` o `rounded-full` en pastillas breves).
- **Alertas con borde completo:** todo aviso de conflicto, error o confirmación lleva borde uniforme de `1px` en sus **cuatro lados** (`--state-conflict-border` o `--state-success-border`) sobre su fondo suave. Quedan descartadas las barras gruesas en un solo costado (`border-l-4`).

### Iconografía Vectorial
- **Cero emojis:** no se usan emojis ni caracteres pictográficos Unicode en títulos, botones, estados vacíos, alertas ni confirmaciones.
- **Trazo SVG uniforme:** todos los iconos son SVGs inline geométricos con `stroke-width="1.75"`, `stroke-linecap="round"` y `stroke-linejoin="round"`. Cuando acompañan texto visible, declaran `aria-hidden="true"` y `focusable="false"`.

### Ergonomía Táctil y Teclado
- **Objetivo táctil mínimo (`.touch-target`):** todo botón de horario, selector de servicio, fecha interactiva, enlace tipo tarjeta y botón de envío garantiza al menos **`48px` de altura** (`min-block-size: 48px`) y **`44px` de ancho** (`min-inline-size: 44px`), con separación suficiente para evitar toques accidentales en móvil.
- **Prevención de zoom forzado en móvil:** `input`, `select` y `textarea` fijan `font-size: max(16px, 1rem)` para que iOS Safari no amplíe ni desplace el encuadre al enfocar un campo.
- **Foco visible:** todo elemento interactivo conserva `:focus-visible` con `outline: 2px solid var(--ring-focus)` y `outline-offset: 2px`.

---

## 5. Formularios, Filtrado de Entrada, Movimiento y Accesibilidad

### Selector de Código de País y Filtrado Estricto de Entrada
- **Selector nativo con superficie personalizada (`CountryCodeSelect`):** la elección del prefijo internacional utiliza un elemento `<select autoComplete="tel-country-code">` transparente superpuesto sobre un contenedor compacto (`min-h-[48px]`, borde `--border-strong`, fondo `--bg-surface`, radio `--radius-sm`). La vista frontal presenta el código ISO-2 en mayúsculas (`MX`), el código de marcación en cifras tabulares (`+52`) y un chevrón vectorial, preservando navegación nativa de teclado, búsqueda por escritura, rueda de selección móvil y compatibilidad uniforme en todos los navegadores (incluido Firefox, sin depender de `appearance: base-select`).
- **Catálogo E.164 sin duplicados ni emojis:** las opciones se dividen en `<optgroup label="Frecuentes">` y `<optgroup label="Todos los países">` (orden alfabético en español, formato `"México (+52)"`). Cada código ISO-2 aparece una sola vez en todo el selector para evitar opciones repetidas y distinguir territorios que comparten prefijo (`+1`, `+44`, `+7`).
- **Teléfono nacional (`#customer-phone`):** declara `type="tel"`, `inputMode="numeric"`, `pattern="[0-9]*"` y `autoComplete="tel-national"`. Bloquea en `beforeinput` cualquier inserción no numérica, sanea el valor en `change` y ajusta dinámicamente la longitud máxima de dígitos locales (`15 - dígitosDelPrefijo`) para cumplir el límite ITU-T E.164. Al pegar o autocompletar un número con prefijo internacional (`+` o `00`), detecta automáticamente el país correspondiente y conserva únicamente los dígitos locales.
- **Nombre de quien reserva (`#customer-name`):** admite exclusivamente letras Unicode (`\p{L}`), marcas combinantes (`\p{M}`) y espacios simples hasta 120 caracteres. Respeta ciclos de composición IME y teclas muertas (`compositionstart` / `compositionend`) para no interrumpir acentos ni diacríticos, bloqueando dígitos y símbolos tanto al teclear como al pegar.

### Validación Progresiva en Formularios
- Cada campo obligatorio inicia con `aria-invalid="false"`.
- El estilo y mensaje de error se muestran únicamente tras la interacción de la persona (al salir del campo en `blur` o al intentar enviar el formulario en `submit`), apoyándose en `:user-invalid` y sincronizando `aria-invalid="true"`.
- En cuanto la persona corrige el contenido durante el evento `input`, el estado de error se limpia sin esperar a perder el foco.
- El atributo `aria-describedby` apunta al identificador del mensaje de error **solo cuando dicho mensaje está presente y visible**, evitando referencias rotas o lecturas vacías.
- En contextos de salud o bienestar se solicita únicamente un motivo general y breve de la cita, sin pedir diagnósticos ni historial clínico.

### Regiones Vivas y Lectores de Pantalla
- **Actualizaciones no intrusivas (`aria-live="polite"`):** una región viva centralizada anuncia cambios de contexto como el número de horarios disponibles al cambiar de día o servicio.
- **Avisos urgentes (`role="alert"`):** las colisiones `409 Conflict` y los fallos de envío al confirmar se presentan con `role="alert"` para que el lector de pantalla los comunique de inmediato.
- **Ocultamiento visual accesible (`.visually-hidden`):** utiliza la regla canónica `.visually-hidden:where(:not(:focus-within, :active))` con `clip-path: inset(50%)`, manteniendo accesibles etiquetas auxiliares y permitiendo revelar cualquier elemento interno si recibe foco de teclado.

### Política de Movimiento GPU-only y `prefers-reduced-motion`
- **Composición exclusiva en GPU:** toda animación o micro-interacción opera únicamente sobre `opacity` y `transform` con curva `cubic-bezier(0.22, 1, 0.36, 1)`, sin animar propiedades de diseño (`height`, `width`, `top`, `left`, `margin`, `padding`), sin `backdrop-filter` animado y sin dependencias de animación en JavaScript (`CLS = 0`).
- **Movimiento espacial por inclusión explícita (`@media (prefers-reduced-motion: no-preference)`):** no se aplica ningún reinicio global destructivo sobre `*` en `prefers-reduced-motion: reduce`, de modo que las transiciones no espaciales de color, borde y foco (`140ms`) se mantienen legibles. Las animaciones espaciales o cíclicas solo se activan cuando el sistema no solicita reducir el movimiento:
  - `.ui-enter`: entrada suave de bloques (`opacity` + `translate3d(0, 10px, 0)`, `360ms`, retardo escalonado opcional mediante `--enter-delay`). Sin movimiento activo, los elementos aparecen directamente en su posición final.
  - `.ui-reveal`: aparición breve para cambios de vista, confirmación y alertas dinámicas (`opacity` + `translate3d(0, 6px, 0)`, `240ms`).
  - `.ui-press`: respuesta táctil sutil (`scale(0.985)` en `:active` solo bajo `no-preference`, conservando siempre transiciones de color y borde).
  - `.live-dot-pulse`: pulso ligero por `opacity` y `scale` en el punto indicador de conexión en vivo.
- **Bloques de carga (*Skeletons*):** mientras se consulta la disponibilidad de una nueva fecha o servicio, el contenedor activo declara `aria-busy="true"`. Los marcadores `.skeleton-pulse` pulsan suavemente solo mediante `opacity` dentro de `@media (prefers-reduced-motion: no-preference)`. En `@media (forced-colors: active)`, desactivan la animación, aplican borde `1px solid GrayText` y acotan `forced-color-adjust: none` exclusivamente a dichos marcadores.

---

## 6. Disponibilidad en Tiempo Real y Recuperación ante `409 Conflict`

### Sincronización Continua vía SSE
La vista pública `/[slug]` abre una suscripción `EventSource` contra `/api/tenants/[slug]/availability/stream`. Cuando llega un evento `slot_occupied` correspondiente al día consultado:
1. La lista de horarios disponibles se actualiza en segundo plano sin recargar el documento.
2. Si la persona aún no había elegido ese horario, continúa llenando el formulario sin interrupciones.
3. Si el horario recién ocupado era el que estaba seleccionado en pantalla, se desmarca ese botón, se conserva todo lo escrito en el formulario y se informa mediante un aviso claro para que elija otro horario libre.

### Recuperación Optimista al Enviar (`409 Conflict`)
Si dos personas pulsan confirmar sobre el mismo horario casi al mismo instante y el servidor responde `409 Conflict` (`BOOKING_CONFLICT`), la interfaz nunca borra el trabajo de quien reservaba:
1. **Conserva intactos** el nombre, el país seleccionado, el teléfono local y el motivo o nota capturados en el formulario.
2. **Limpia únicamente** la selección del horario que acaba de ocuparse.
3. **Muestra un bloque de alerta** (`role="alert"`, fondo `--state-conflict-bg`, borde completo `--state-conflict-border`, texto `--state-conflict`) redactado en español directo: explica que otra persona acaba de apartar ese horario y pide seleccionar una nueva hora disponible.
4. **Recarga de inmediato** la disponibilidad actualizada para la fecha y el servicio elegidos, trasladando la atención a la cuadrícula de horarios libres para completar la reserva en un solo toque adicional.


---

## 7. Panel Operativo del Negocio (`/admin/login` y `/[slug]/admin`)

El panel operativo mantiene exactamente la misma paleta, tipografía y ergonomía táctil que la vista pública para ofrecer una herramienta clara en mostrador, tableta o teléfono móvil.

### Acceso y Aislamiento Visual entre Negocios
- **Formulario de acceso (`/admin/login`):** combina selector nativo de negocio (`autoComplete="organization"`), correo (`type="email"`, `autoComplete="username"`) y contraseña (`autoComplete="current-password"`) con alternador explícito para mostrar u ocultar el texto capturado, validación progresiva y avisos `role="alert"` con borde en los cuatro lados.
- **Vista de acceso restringido (`403`):** cuando una cuenta autenticada intenta abrir el panel de otro `slug`, se presenta una pantalla sobria que explica la restricción sin exponer nombres, catálogo ni métricas del negocio ajeno, ofreciendo acceso directo al propio panel o al cambio de cuenta.

### Navegación Operativa y Vistas Responsivas
- **Pestañas accesibles (`role="tablist"`):** una sola fila desplazable horizontalmente organiza las tres áreas de trabajo (`Agenda`, `Servicios y recursos`, `Horarios y bloqueos`) con navegación por teclado (`ArrowLeft`, `ArrowRight`, `Home`, `End`) y subrayado estructural de `3px` en `--accent` para no depender únicamente del color.
- **Agenda en vivo (tarjetas en móvil y tabla en escritorio):**
  - En pantallas estrechas (`md:hidden`), cada cita se presenta como una tarjeta con horario, estado, teléfono y acciones de altura mínima `48px`.
  - En escritorio (`hidden md:block`), los registros se ordenan en una `<table>` semántica dentro de una región desplazable por teclado (`tabindex="0"`, `role="region"`), encabezados fijos (`sticky`) y cifras alineadas mediante `tabular-nums`.
  - La agenda escucha la conexión SSE del negocio para refrescar citas al instante cuando se ocupan, confirman o liberan horarios.
- **Catálogo y horarios:** formularios directos para dar de alta o editar especialistas, salas y servicios (fijando `capacity = 1` en citas individuales y habilitando cupos múltiples en sesiones grupales), configurar la jornada semanal de lunes a domingo por negocio o recurso y registrar bloqueos temporales en la zona horaria del negocio.

### Confirmación con `<dialog>` Nativo (`ConfirmActionDialog`)
- Las acciones destructivas —como cancelar una cita vigente o eliminar un bloqueo de horario— utilizan el elemento `<dialog>` nativo abierto mediante `showModal()`, sin librerías externas ni atributos redundantes (`role="dialog"` o `aria-modal`).
- **Cierre ligero y teclado:** soporta cierre con tecla `Escape`, gesto atrás en móvil y toque fuera del cuadro sobre `::backdrop` (`closedby="any"` con respaldo por coordenadas `pointerdown`/`pointerup` para navegadores sin soporte nativo), conteniendo el desplazamiento con `overscroll-behavior: contain` sin bloquear el `overflow` de `<body>`.
- **Foco seguro:** en confirmaciones destructivas (`--state-conflict`), el foco inicial aterriza sobre el botón seguro de conservación/cancelación y al cerrarse regresa automáticamente al botón que invocó el diálogo.
