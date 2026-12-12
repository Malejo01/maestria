# LS391 · Los textos de carga que dejó dudosos LS368

Rama `ls/ls391-cargando` (sobre `ls/ls368-mensajes-de-carga`).

## Qué había

- Cuatro «Cargando…» pelados, que no decían qué se cargaba: `CARGANDO.pantalla` (usado en la práctica, en la pestaña del grupo y en la entrada de la cuenta) y `RESULTADOS.cargando` (el botón «Explicame el error» mientras piensa).
- Un «Cargando ficha...» escrito a mano en `components/classroom-student-dialog.tsx`, con tres puntos y fuera de `lib/textos.ts`.
- Cinco pantallas del docente que consultan en el servidor y heredaban la carga genérica «de espacio de docente»: banco, tarea (`tareas/[id]`), correcciones, institución y calendario. La ficha del alumno y el grupo ya tenían la suya (LS368).

## Qué se hizo

| Caso | Cambio |
|---|---|
| `CARGANDO.pantalla` | Pasa a «Cargando la pantalla…» (solo lo usa el `loading.tsx` genérico de `(app)`). |
| Práctica | `CARGANDO.practica`: «Cargando tu práctica…». |
| Pestaña del grupo | `CARGANDO.grupo`: «Cargando el grupo…». |
| Entrada de la cuenta (`OnboardingGate`) | `CARGANDO.cuenta`: «Cargando tu cuenta…». |
| Explicación de un error | `RESULTADOS.cargando`: «Armando la explicación…». |
| Diálogo de la ficha en un grupo | `CARGANDO.ficha`, ya sin literal en el componente. |
| `loading.tsx` nuevos | `teacher/banco`, `teacher/tareas/[id]` (cubre `revisar`), `teacher/correcciones`, `teacher/institucion`, `teacher/calendario`. Todos con `EsqueletoDePantalla` y su `CARGANDO.<clave>`. |

## Tests

- `tests/cargando-ls391.test.tsx` (nuevo): cada `loading.tsx` del docente (los cinco nuevos más grupo y ficha) se dibuja con una región de estado cuyo nombre es su texto; guardia de que no queda ningún «Cargando…» pelado en `app/`, `components/`, `lib/` y `hooks/` (con autotest del detector); y guardia de que en `app/` y `components/` no hay ningún literal «Cargando …» fuera de `lib/textos.ts`.
- `tests/estados-de-carga.test.ts`: las cinco rutas nuevas entran a `RUTAS_PESADAS` (existencia del archivo, esqueleto del sistema, etiqueta).

## Textos para Mauro

«Cargando la pantalla…», «Cargando tu práctica…», «Cargando tu cuenta…», «Cargando tu banco de preguntas…», «Cargando la tarea…», «Cargando las correcciones…», «Cargando tu institución…», «Cargando el calendario…» y, en el botón de explicar, «Armando la explicación…». Voseo, y ninguno lleva «sólo».

## Para decidir

- `components/explanation-modal.tsx:105` detecta la carga con `explanation.includes('Cargando')`: es una heurística sobre el texto, no un texto que se vea. Funcionaba con el viejo; no depende de `RESULTADOS.cargando`, pero conviene reemplazarla por un estado explícito (otro ítem).
- Quedan textos de espera escritos a mano fuera de `lib/textos.ts` que no empiezan con «Cargando» y no entran en esta guardia: «Corrigiendo...», «Analizando...», «Generando...», «Generando Revancha...», «Creando tu desafío de revancha...», «Enviando...», «Leyendo el archivo...» (`quiz-engine`, `results-screen`, `explanation-modal`, `feedback-button`, `curriculum-selector`). Con tres puntos en vez de «…».
- No se miró en el navegador.
