# EQB4.6 · axe y teclado en las pantallas docentes

Medido el 22/12/2026 contra el dev de staging (`:3400`, `loopB/integracion` con EQB1 a EQB3; EQB4 todavía no está). Docente `eqb-laura-1` (curso) y `eqb-monica-1` (particular, solo Hoy, Tareas, Cursos/Alumnos, Materias y Armar a 1280 claro). axe-core con las etiquetas wcag2a, wcag2aa, wcag21a, wcag21aa, wcag22aa y best-practice. El oscuro se activó con `localStorage['maestria-tema']='oscuro'`.

## Cobertura

- **Pantallas con axe, 4 combinaciones** (390 y 1280, claro y oscuro): Hoy, Tareas, Cursos, Alumnos, Materias, un grupo con sus 5 pestañas, «Quién hizo», Corregir (general y de un alumno), ficha, Mi cuenta, Avisos, «Cómo das clases», Importar, Banco, Traer, Calendario, Diagnóstico, Institución, Revisá y aprobá, imprimir tarea, imprimir una, imprimir el grupo y Armar. Son 29 pantallas y 116 corridas.
- **Informe para la familia** (`/informe/[token]`): 4 combinaciones, sin hallazgos.
- **Diálogos con teclado**: 27 disparadores probados con Enter, 30 Tab y 30 Shift+Tab, Escape y foco devuelto, en las 4 combinaciones. Hubo 14 diálogos distintos, entre ellos Mandar tarea, Armar diagnóstico, Importar lista, Quitar alumno, Quitar tarea, Cerrar tarea, Compartir informe, Quitar de mis grupos, Regenerar, Quitar pregunta, Eliminar y Editar materia, y «¿Para qué materia es la tarea?» del Banco. **Pasaron todos**: tienen `role=dialog`, nombre, foco adentro, foco atrapado, Escape que cierra y foco devuelto al botón. La única excepción es H03.
- **Medidas manuales**: contraste del anillo de foco, foco tapado, desborde horizontal a 390 y 320 px (18 pantallas), `prefers-reduced-motion`, enlace «Saltar al contenido», orden de Tab, `href` de los WhatsApp.
- **No verificado**: «Confirmar y pasar al siguiente». Con los datos actuales no hay ensayos por corregir («Sin respuestas largas por corregir»), así que no hay botón. El código mueve el foco a propósito (`components/docente/correcciones.tsx:256-258`). Hace falta sembrar un ensayo pendiente. Tampoco apreté «Armar la tarea» (llama a la IA). No usé lector de pantalla real.
- **Marca EQB4.x**: ningún hallazgo cae en Hoy, CSV/Moodle, ficha ni pestañas a 390, que es lo que cambian EQB4.1 a 4.4. Los de la ficha y las pestañas de grupo son transversales y no los toca ese trabajo.

## Resumen

axe estático dio **0 críticos** y **1 serio**, que es el mismo hallazgo en dos modos. Casi todo lo grave salió del teclado y de las medidas a mano, que axe no ve. La severidad de los manuales es estimada por mí.

| Impacto | Hallazgos | Cuáles |
|---|---|---|
| Serio | 3 | H01 (axe), H02, H03 |
| Moderado | 5 | H04, H05, H06, H07, H08 |
| Menor | 4 | H09, H10, H11, H12 |

| Pantalla | Hallazgos |
|---|---|
| Global (barra, base CSS) | H02, H04, H12 |
| Grupo, tareas y «Quién hizo» | H03, H06, H07, H09, H12 |
| Imprimir (grupo) | H01 |
| Armar | H05 |
| Grupo, pestaña Diagnósticos | H08 |
| Banco | H02 |
| Materias | H10 |
| Avisos (campanita) | H11 |
| Hoy, Cursos, Alumnos, Tareas, ficha, Corregir, Mi cuenta, Importar, Calendario, informe familia | 0 propios (solo los globales) |

## Hallazgos

| # | Pantalla · ancho/modo | Problema | WCAG | Selector | Impacto axe | Propuesta | Esfuerzo / impacto |
|---|---|---|---|---|---|---|---|
| H01 | `/teacher/grupos/[id]/imprimir` · 390, claro y oscuro | La tabla con `overflow-x-auto` se desplaza pero no se alcanza con teclado: no tiene contenido enfocable ni `tabindex`. Captura: `imprimir-grupo-390-region-scroll.png`. | 2.1.1 Teclado | `section:nth-child(2) > .overflow-x-auto.print\:overflow-visible` | **serious** `scrollable-region-focusable` | Al contenedor, `tabIndex={0} role="region" aria-label="Tabla de notas del grupo (se desplaza a los costados)"` y `focus-visible:outline-foco`. Texto en `lib/textos.ts` (clave nueva en el bloque de imprimir). Ya hay un patrón igual en «Quién hizo», que sí lo cumple. | S / M |
| H02 | Global · **390** (barra inferior), y Banco con la barra «1 pregunta elegida» | Con Tab, el foco queda **detrás de la barra inferior fija** (Cursos, Materias, Tareas). Medido a 390: varias paradas tapadas en el grupo (entre ellas «Quién falta», «Ver quién la hizo» y «Reabrir») y 21 en el Banco; las que dependían del overlay del dev no las conté. En el Banco, la barra pegajosa tapa «Editar» y «Sacar del banco». Captura: `foco-tapado-barra-390.png`. | 2.4.11 Foco no oculto (WCAG 2.2 AA) | `nav` inferior (`a.relative.flex.min-h-16`) y `div.sticky.bottom-[calc(var(--alto-barra-inferior…` | no lo detecta axe | `html { scroll-padding-bottom: calc(var(--alto-barra-inferior) + env(safe-area-inset-bottom) + 1rem) }` en `globals.css`. En el Banco, sumar la altura de la barra de selección (`scroll-padding-bottom` en el contenedor o `scroll-mt` en las tarjetas). | S / A |
| H03 | Grupo, tareas · «Duplicar a otro grupo» · 1280 y 390 | Al apretar Enter el botón se pone `disabled` mientras espera (≈2,6 s), así que **el foco cae a `<body>`**, sin texto de progreso en el botón ni aviso. Cuando abre el diálogo «Mandar la tarea», Escape manda el foco al `<h1>` y no al botón. Cada Enter **crea otra copia sin confirmar** (`components/docente/grupo/tareas-del-grupo.tsx:140-150`). Además, el nombre promete «a otro grupo», pero el diálogo no deja elegir grupo y puede decir «Ya usaste los cursos de tu plan Aula». | 2.4.3 Orden del foco, 4.1.3 Mensajes de estado, 3.2.2 | `button[aria-label^="Duplicar a otro grupo"]` | no lo detecta axe | Usar `aria-disabled` y no `disabled` (el foco se queda). Mostrar «Duplicando…» (`DUPLICAR_TAREA.duplicando` ya existe y no se usa acá) dentro de la región `role=status`. Al cerrar el diálogo, devolver el foco a la tarjeta de la copia. Renombrar a «Duplicar y mandar» o abrir primero un selector de grupo. | M / A |
| H04 | Global · claro y oscuro | El **anillo de foco** por defecto es `outline-ring/50` (`app/globals.css:179`): contraste **2,18:1 en claro y 2,82:1 en oscuro** contra el fondo. Afecta a los enlaces de la barra (Hoy, Cursos, Materias, Tareas, logo), a `summary` y a los botones con anillo de 3 px (21 en el Banco; no medí si además cambia el borde). Los inputs y selects usan `--foco` pleno (5,18:1 y 7,41:1). Capturas: `anillo-de-foco-nav-claro-1280.png` y `anillo-de-foco-nav-oscuro-1280.png`. | 1.4.11 Contraste no textual (2.4.7) | `*` en `@layer base`; `header nav a` | no lo detecta axe | `@apply border-border outline-ring;` (sin `/50`). Para los botones, `ring-ring/50` a `ring-ring`. Los valores salen de `--foco` (`#2d5bff` claro, `#8ca6ff` oscuro), sin literal nuevo. `tests/sistema-de-diseno.test.ts` no debería quejarse. | S / A |
| H05 | Armar (`/teacher?seccion=tareas&armar=1`) · todos | No hay `<h1>`: «Armar el cuestionario» es un `<h2>`. | 2.4.6 (best practice) | `html` | moderate `page-has-heading-one` | Pasar «Armar el cuestionario» a `h1` (o un `h1` solo para lectores de pantalla). | S / M |
| H06 | Grupo, tareas, «Quién hizo» · 1280 y 390 | La planilla es una región con `id` pero **sin nombre**: aparece como landmark repetido. Además hay **3 paradas de Tab por fila** (menú, WhatsApp, copiar), 72 en un curso de 24, sin forma de saltearlas. Escape no la oculta y «Ocultar» queda unos 400 px más arriba. | 1.3.1, 2.4.1 | `#planilla-de-la-tarea-abierta` | moderate `landmark-unique` | `aria-labelledby` apuntando al título «Quién hizo «…»». Escape oculta la planilla y devuelve el foco a «Ocultar». Un enlace «Saltar la lista» al final de la planilla. Evaluar poner «Recordarle» y «Copiar» dentro del menú de la fila. | M / M |
| H07 | Barra de arriba · buscador «¿Qué querés hacer?» · todos | El campo es un `combobox` con `aria-expanded="false"`, pero al enfocarlo muestra 4 botones («Imprimir una tarea», «Mandarle una tarea…», «Ver quién no la hizo», «Agregar un alumno») que **no están en la lista**. ArrowDown no hace nada. Resultado: **4 paradas de Tab extra en cada pantalla** antes de llegar al contenido. | 4.1.2, 2.4.3, 2.1.1 | `[data-buscador-de-la-barra]` | no lo detecta axe | Pasar las sugerencias a `role=option` dentro del `listbox` (`aria-activedescendant` y ArrowDown/ArrowUp), o ponerles `tabIndex={-1}`. Que `aria-expanded` refleje el estado real. | M / M |
| H08 | Grupo, pestaña Diagnósticos · todos | El estado vacío «Todavía no armaste un diagnóstico…» es un `h3` sin `h2` antes. | 1.3.1 (best practice) | `h3` en la pestaña | moderate `heading-order` | Cambiar a `h2`. | S / B |
| H09 | Menús «Más acciones…» · 1280 | El portal de Radix queda fuera de todo landmark. Es falso positivo habitual. Además, «Más acciones para [alumno]» parece tener un solo ítem, «Ver su ficha». | 1.3.1 | `div[data-radix-popper-content-wrapper]` | moderate `region` | Excluir ese selector en la config de axe. Si el menú tiene un solo ítem, usar un enlace directo. | S / B |
| H10 | Materias · «Filtros» · 1280 | El botón abre un panel de filtros sin `aria-expanded` ni `aria-controls`. El lector no dice si está abierto. | 4.1.2 | `button` «Filtros» | no lo detecta axe | `aria-expanded={abierto} aria-controls="panel-filtros"`. | S / B |
| H11 | Campanita «Avisos» · todos | `aria-controls` apunta a un diálogo que todavía no existe en el DOM. axe lo deja en «para revisar». | 4.1.2 | `button[aria-label^="Avisos"]` | incomplete `aria-valid-attr-value` | Poner `aria-controls` solo con el diálogo abierto. | S / B |
| H12 | Tab, todas las pantallas · dev | Aparece `NEXTJS-PORTAL` en el orden de Tab. Es solo del dev y **no es hallazgo** de producto. Lo anoto para que nadie lo persiga. | n/a | n/a | n/a | Ninguna. | n/a |

### Revisiones manuales sin hallazgo

- «Saltar al contenido» es la primera parada y lleva el foco a `main#contenido`. Los encabezados de las pantallas probadas tienen un `h1` y un orden correcto, salvo H05 y H08.
- Con `prefers-reduced-motion: reduce` no corre ninguna animación en Hoy, en el grupo ni al abrir un diálogo. Hay una regla de media query en el CSS.
- Sin desborde horizontal a 390 ni a 320 px en 18 pantallas (la tabla de «Quién hizo» a 390 pasa a tarjetas).
- Los WhatsApp (recordatorio y informe) son `https://wa.me/?text=…` con `target=_blank`, `rel="noopener noreferrer"` y `aria-label` «(se abre en otra pestaña)». No los abrí.
- El diálogo «Compartir el informe» pasa axe, atrapa el foco y devuelve el foco al botón. El texto «Listo. Este link se ve una sola vez…» sale dos veces en `innerText` porque hay una región `role=status` oculta a propósito (`Anuncio`). No es duplicado visible.
- Las 41 comprobaciones de contraste que axe deja «para revisar» en «Quién hizo» son por superposición con la barra fija, no por contraste real. El resto de los textos pasa AA en las 4 combinaciones.
- Editar una pregunta en Revisá y aprobá es edición en línea, no diálogo. El foco va a «Listo: terminar edición» y no se pierde.

## Efectos colaterales en staging

El botón «Duplicar a otro grupo» escribe sin pedir confirmación (H03). Mis pruebas dejaron **8 copias** de las tareas de Laura, todas con prefijo `EQB`, que se ven en Mis tareas como «EQB Tarea 3 · Proporcionalidad (copia)» hasta «(copia 6)» y «EQB Tarea 1 · Ecuaciones y enteros (copia)» y «(copia 2)». «Listas para mandar» pasó de 4 a 12. Se quitan desde Mis tareas. También quedó un link de informe activo para `eqb-alumno-01` (vence en 30 días y se revoca desde «Compartir informe»).

## Los 3 de mejor impacto por esfuerzo

1. **H04**: una línea en `app/globals.css` (`outline-ring/50` a `outline-ring`) arregla el anillo de foco en todas las pantallas y en los dos modos.
2. **H02**: `scroll-padding-bottom` global y en el Banco. Corrige el foco tapado a 390, que afecta a todo el recorrido docente por celular.
3. **H01**: `tabIndex=0`, `role=region` y `aria-label` en la tabla de imprimir. Es el único hallazgo serio de axe.
