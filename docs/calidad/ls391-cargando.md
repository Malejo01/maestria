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

## LS396 · Los textos de espera con tres puntos y el modal de la explicación

Rama `ls/ls396-textos-de-espera` (sobre `ls/ls391-cargando`).

### Textos de espera a `lib/textos.ts`

Nuevo `ESPERANDO` (con «…», un solo carácter): corrigiendo, «Corrigiendo tu respuesta…», analizando, generando, «Generando la revancha…», «Creando tu desafío de revancha…», enviando, «Leyendo el archivo…», «Preparando la explicación…», la tutoría y las dos listas que rotan (la de la explicación de un error y la de la pantalla de espera del cuestionario). `ESPERA.pocas` también pasa a «…». Cambiados: `quiz-engine`, `results-screen`, `explanation-modal`, `feedback-button`, `curriculum-selector`, `loading-screen`. En los dos `placeholder` de ejemplo de `curriculum-selector` solo se cambió «...» por «…» en su lugar (son ejemplos, no avisos de espera).

Decisiones:
- «revancha» en minúscula: la interfaz dice «Tomar revancha de todo el cuestionario»; no es un nombre propio.
- En la pantalla de espera, «Analizando el curriculum…» pasa a «Analizando el temario…»: el vocabulario del producto es «temario».

### Modal de la explicación

`components/explanation-modal.tsx` adivinaba la carga con `explanation.includes('Cargando')`. Ahora tiene la prop `cargando?: boolean`; sin ella, carga quien no tiene explicación. `results-screen` pasa `cargando={!selectedModalExplanation}`. De paso se arregla un defecto: el texto de reemplazo «Preparando la explicación...» no contenía «Cargando», así que el modal lo mostraba como si fuera la explicación en vez de la espera.

### Tests

- `components/explanation-modal.ls396.test.tsx`: con `cargando` y un texto de reemplazo muestra la espera; con `cargando={false}` y un texto que contiene «Cargando» muestra la explicación (los dos fallaban con la heurística vieja); sin la prop, carga solo quien no tiene explicación.
- `tests/cargando-ls391.test.tsx`: guardia de que ningún literal de `app/`, `components/` (sin `ui/`) y `lib/textos.ts` termina en tres puntos pegados a una letra, con autotest del detector. Los comentarios y los spreads no cuentan.
- `components/az7-textos.test.tsx` actualizado al nuevo texto.

### Para decidir

- La guardia no mira otros archivos de `lib/` (los prompts de la IA llevan «...» a propósito) ni lo que llega de la IA o la base.
- No se miró en el navegador.
