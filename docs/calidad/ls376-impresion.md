# LS376 · Impresión

Pantallas para imprimir revisadas: la tarea (`/teacher/tareas/[id]/imprimir`, `ExamenImpreso`), la tarea de a una (`imprimir-una`, `TareaImpresa`), el diagnóstico (`/teacher/diagnosticos/imprimir/[quizId]`, `ImprimirDiagnostico`), el informe del grupo (`/teacher/grupos/[id]/imprimir`, `InformeParaImprimir`) y, aparte, el informe para la familia (`/informe/[token]`). No hay un bloque `@media print` en el CSS: todo va con las variantes `print:` de Tailwind en cada pantalla.

## Qué se encontró

| Pregunta | Resultado |
|---|---|
| ¿Ocultan la barra, los botones y los avisos? | Sí. Las cuatro páginas están en `app/(focus)`, que no tiene barra; la franja con «Volver» e «Imprimir» y el texto de ayuda llevan `print:hidden`; el botón de feedback y el aviso de cookies también. En el informe de la familia, el botón (`ImprimirInforme`), el «ver los otros» y la barra y el pie del marco de entrada llevan `print:hidden`. |
| ¿Evitan cortar una pregunta entre páginas? | Sí: cada pregunta (`<li>`), cada fila de las tablas del informe del grupo, cada renglón de la clave y las secciones cortas llevan `break-inside-avoid`. Las hojas del alumno y de la clave empiezan en página nueva (`break-before-page`). **Faltaba:** los títulos de sección del informe del grupo (Planilla, Temas, Tareas) podían quedar solos al pie de una hoja; ahora llevan `break-after-avoid`. |
| ¿Colores legibles en blanco y negro, sin depender del fondo? | Las hojas de tarea, tarea de a una, clave e informe del grupo no usan ningún `bg-`: todo es texto, bordes y líneas. El informe de la familia pasa sus cajas a `print:bg-white` con borde. **Faltaba, y era el problema más grande:** en modo oscuro el texto es claro sobre un fondo que el navegador no imprime, así que la hoja salía en blanco con letras casi invisibles. |
| ¿El título y la fecha salen en la primera hoja? | Sí: el `<header>` de la hoja del alumno lleva materia, título (`h1`) y las líneas «Alumno» y «Fecha» para escribir; el informe del grupo lleva título y «al día de hoy» (fecha de Argentina, LS350). El informe de la familia lleva el nombre y las materias arriba; su fecha (vigencia del link) va en el pie. |
| ¿Todo con tokens? | Sí; no se agregó ningún literal. |

## Corregido

1. **Impresión siempre en modo claro** (`lib/impresion-en-claro.ts`, `components/sistema/impresion-en-claro.tsx`, montado en `app/layout.tsx`): al `beforeprint` (botón «Imprimir» o Ctrl+P) pone `data-theme="claro"` en `<html>` y al `afterprint` devuelve el modo que había. Los colores salen de los tokens del modo claro. Test: `lib/impresion-en-claro.test.ts` (pasa a claro y vuelve, en claro no cambia nada, un `afterprint` suelto no toca, quita los escuchas).
2. **Títulos de sección del informe del grupo con `break-after-avoid`** (`components/docente/grupo/informe-para-imprimir.tsx`).

## Guardia

`tests/impresion.test.ts`: cada página de imprimir está en `(focus)`; cada hoja tiene `print:hidden`, `print:max-w-none`, `window.print()`, `h1` y `break-inside-avoid`; las hojas de tarea, tarea de a una e informe del grupo no usan `bg-`; el encabezado de la hoja del alumno lleva `h1` y la línea de fecha; los `h2` del informe del grupo llevan `break-after-avoid`; el informe de la familia y el marco ocultan lo suyo; el layout raíz monta `ImpresionEnClaro`.

## Dudosos (no se tocaron)

| Dónde | Duda |
|---|---|
| `print:bg-white` en el informe de la familia (`app/(entrada)/informe/[token]/page.tsx`) | Es el blanco de Tailwind, no un token; con el modo claro forzado al imprimir ya no hace falta, pero no estorba. |
| `components/ui/toast*` (Toaster, vendored) | No lleva `print:hidden`: un aviso que esté en pantalla justo al imprimir saldría en el papel. Es de corta vida. |
| Informe de la familia, fecha | Sale solo la vigencia en el pie; si se quiere la fecha de emisión arriba, hay que decidir cuál. |
| Impresión desde Safari/Firefox | Se revisó la fuente, no se imprimió en cada navegador; `beforeprint`/`afterprint` existen en los tres. |

## LS387 · lo que había quedado dudoso

| Dudoso de LS376 | Qué se hizo |
|---|---|
| El `Toaster` (avisos emergentes) salía en papel | `components/ui/toaster.tsx`: el `ToastViewport` lleva `print:hidden`. Se compuso desde el wrapper; `components/ui/toast.tsx` (vendored) no se tocó. |
| `print:bg-white` en el informe de la familia era un blanco de Tailwind, no un token | `app/(entrada)/informe/[token]/page.tsx`: las tres apariciones pasan a `print:bg-superficie-tarjeta` (el blanco del modo claro; `ImpresionEnClaro` fuerza ese modo al imprimir). |
| Otros flotantes | Revisados `fixed` y `sticky`. Ya ocultos: botón «¿Algo no anduvo?» y aviso de cookies. Agregado `print:hidden` a: barra superior y barra inferior del celular (`components/caparazon/caparazon.tsx`), fondo y caja de `Dialog` y `AlertDialog` (`components/ui/dialog.tsx`, `alert-dialog.tsx`: un diálogo abierto tapaba la hoja con su fondo oscuro) y la barra de resumen de `diagnostico-impreso.tsx` (pantalla de carga). |
| Sin cambio | Avisos en línea (sesión vencida, instalar la app, aviso urgente) no flotan: son parte del flujo y quedan donde estén. El cuestionario a pantalla completa (`quiz-overlay`) y el recorrido guiado no se tocaron: no son hojas imprimibles. |

Guardia: `tests/impresion.test.ts` suma tres pruebas: el informe de la familia sin `print:bg-*` literal, los flotantes con `print:hidden` (toaster, barras del caparazón, feedback, cookies, diálogos, sticky de carga) y que todo `fixed` de los componentes globales montados lleve `print:hidden`.

Dudoso que sigue: no se imprimió en cada navegador; el recorrido guiado (`recorrido.tsx`, `fixed`) sigue sin `print:hidden` a propósito, porque solo vive mientras se hace el recorrido.
