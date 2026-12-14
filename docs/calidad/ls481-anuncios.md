# LS481 · Regiones vivas en las pantallas que se refrescan solas (WCAG 4.1.3)

Criterio: una región viva anuncia lo que CAMBIA, una vez, en `polite`. Nada de «actualizado hace N s» ni del mismo texto vuelto a escribir.

## Barrido

| Pantalla | Región | Veredicto |
|---|---|---|
| En vivo del docente (`components/docente/grupo/en-vivo.tsx`) | `role="status"` con «N rindiendo ahora» | Bien: React no reescribe un texto igual; cambia solo cuando cambia la cuenta. Los «hace N s» de cada fila NO están en región viva. |
| En vivo del docente | (faltaba) quién empezó o terminó | Agregado: región `Anuncio` (polite) que dice «Ana terminó.» / «Beto empezó.» / «N alumnos empezaron.» una sola vez. El primer pedido no anuncia nada. |
| Pastilla «N rindiendo ahora» (`rindiendo-ahora.tsx`) | `aria-live="polite"` siempre montada | Bien: el botón aparece o cambia de número solo con datos nuevos. Sin cambios. |
| Campanita (`components/sistema/campanita.tsx`) | contador `aria-live` polite | Ruido: se reescribía el contador al cargar y en cada vuelta a la pestaña con el mismo número. Arreglado: solo anuncia cuando el número cambia (no al cargar). |
| Mis tareas del alumno (`components/alumno/mis-aulas.tsx`) | `role="status"` «Buscando tus tareas…» | Ruido: al volver a la pestaña o salir de un cuestionario se releía y el cartel de carga tapaba la lista y se volvía a anunciar. Arreglado: el cartel es solo de la primera lectura. |
| Mis tareas del alumno | (faltaba) tarea nueva | Agregado: `Anuncio` polite «Te llegó una tarea nueva.» solo cuando la cantidad sube. |
| Hoy / Esta semana (`esta-semana.tsx`) | `aria-live` en «Copiado» | Bien: cambia solo al tocar. |
| Planilla del grupo | `aria-live` «Mostrando N de M» | Bien: texto estable con los mismos datos. |
| Planilla de tarea, página del grupo | `role="status"` de carga | Bien: aparecen solo mientras carga. |
| Tareas del grupo (`tareas-del-grupo.tsx`) | `role="alert"` del error | Bien: es un error de una acción, no del refresco. |
| Estado de generación (`revisar-cuestionario.tsx`) | `role="status"` con el anuncio | Bien: ya viene espaciado por `ESPERA_DEL_ANUNCIO_MS` (un aviso por preguntas llegadas, no por cada una). Sin cambios. |
| Espera de preguntas | `role="status"` | Bien: cambia una vez (corto → largo a los 4 s). |

Ninguna región es `assertive`.

## Cambios

- `hooks/use-anuncio-de-cambio.ts` (nuevo): `useAnuncioDeCambio(valor, { inicial?, cambio, igual? })`. Con datos iguales no toca el texto; `cambio` devuelve el texto o `null` si no vale la pena anunciar.
- `components/docente/grupo/en-vivo.tsx`, `components/sistema/campanita.tsx`, `components/alumno/mis-aulas.tsx`: usan el hook.
- `lib/textos.ts`: `enVivo.anuncio.{empezo,termino}`, `MIS_TAREAS_ALUMNO.tareasNuevas`.

## Tests (fake timers, con MutationObserver sobre la región)

- `hooks/use-anuncio-de-cambio.test.tsx` (4): dos refrescos iguales no cambian la región; un cambio real se anuncia una vez.
- `components/docente/grupo/en-vivo.test.tsx` (+1; dos tests existentes ahora distinguen el resumen del anuncio).
- `components/sistema/campanita.test.tsx` (+1).
- `components/alumno/mis-aulas-anuncios.test.tsx` (1): sin «Buscando…» al releer.

## Para Mauro

Nada de migraciones. Un cambio visible: en Mis tareas, releer ya no muestra «Buscando tus tareas…» sobre la lista.
