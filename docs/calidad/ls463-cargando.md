# LS463 · Estados de carga por sección

## Inventario

Todo segmento async de `app/(app)` (páginas y layouts) ya estaba cubierto por `app/(app)/loading.tsx` (esqueleto del sistema con `ZonaDeCarga`: `role="status"`, `aria-busy`, texto sr-only, latido de Framer Motion con `useReducedMotion()`), y las rutas pesadas del docente y del alumno tenían el suyo con su propia etiqueta (LS368, LS391): panel del docente, grupo, ficha, tarea, banco, correcciones, institución, calendario, historial, autodidacta y `/admin`. Eso no se tocó.

Lo que faltaba:

| Segmento | Antes | Ahora |
| --- | --- | --- |
| `/aulas` (Mis tareas del alumno) | «Cargando la pantalla…» genérico | `CARGANDO.tareasDelAlumno` |
| `/cuenta` y `/cuenta/avisos` | genérico | `CARGANDO.cuenta` (ya existía) |
| `/practicar` | genérico | `CARGANDO.practica` (ya existía) |
| `/aula/[codigo]` (link de grupo) | sin `loading.tsx` | `CARGANDO.grupoPorLink` |
| `/informe/[token]` (familia) | sin `loading.tsx` | `CARGANDO.informe` |
| hojas para imprimir (`(focus)/teacher/**/imprimir*`) | sin `loading.tsx` | uno en `app/(focus)/teacher`: `CARGANDO.paraImprimir` |

Todos usan `EsqueletoDePantalla` del sistema: sin animaciones nuevas.

Quedan con el genérico, con motivo: `/reportes/[id]` (una fila por id). Sin `loading.tsx` posible: `app/(app)/layout.tsx` (lee sesión y modalidad antes de dibujar el marco; no hay un marco afuera donde poner un esqueleto).

## Guardia

`tests/cargando-por-seccion.test.tsx`: todo `page`/`layout` async de `app/(app)` tiene un `loading.tsx` propio o de una carpeta de arriba, con etiqueta de `CARGANDO`; si es el genérico `CARGANDO.pantalla` tiene que estar en una lista de excepciones con motivo (y la lista se vacía sola si deja de ser cierta). Además comprueba los tres de las otras secciones y que cada `loading.tsx` nuevo se dibuja con `role="status"`, `aria-busy="true"` y su nombre. Rojo comprobado quitando uno.

## Textos nuevos (para Mauro)

`CARGANDO.tareasDelAlumno` «Cargando tus tareas…» · `CARGANDO.grupoPorLink` «Buscando el grupo…» · `CARGANDO.informe` «Cargando el informe…» · `CARGANDO.paraImprimir` «Preparando la hoja para imprimir…».

## Para mirar en el navegador

Con la red limitada (3G lenta): `/aulas`, `/cuenta`, `/practicar` (esqueleto adentro de la barra), `/aula/<código>`, `/informe/<token>` y una hoja impresa (esqueleto solo, sin barra).
