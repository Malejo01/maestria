# LS368 · Los estados de carga

Hecho sobre `loop4/integracion` (rama `ls/ls368-mensajes-de-carga`). Tres cosas: giradores sin nombre, rutas pesadas sin `loading.tsx` propio y avisos largos de espera en cargas cortas.

## Qué había

- **Un solo `loading.tsx`** (`app/(app)/loading.tsx`, AM8), que cubre todo `(app)` con una etiqueta genérica, y nada en `/admin`.
- **114 giradores** (`<Cargando />`) en `app/` y `components/`. 27 sin texto ni región de estado a tres líneas: 18 dentro de botones (el botón da el nombre) y 9 sueltos en pantalla, sin nombre para un lector de pantalla: `/history` (3: la carga inicial, la lista de intentos y el `Suspense`), el diagnóstico del curso del docente, las cuatro listas del selector de temario (carreras, años, materias, etc.) y el resumen de pago.
- **«Puede tardar hasta medio minuto»** aparecía en cuanto se apretaba el botón de armar preguntas (`/autodidacta/[id]`), aunque la carga fuera corta; la corrección del trabajo práctico decía «puede tardar un momento» desde el primer segundo.

## Qué se hizo

| Caso | Cambio |
|---|---|
| Girador solo en pantalla | `CargandoConNombre` (`components/sistema/cargando.tsx`): `role="status"` con el girador y el texto, solo para el lector o visible con `visible`. Puesto en `/history` (3), el diagnóstico del docente, el selector de temario (4) y el resumen de pago. Textos en `CARGANDO`. |
| Ruta pesada sin `loading.tsx` | Nuevos: `app/(app)/teacher/loading.tsx`, `teacher/grupos/[id]`, `teacher/alumnos/[userId]`, `history`, `autodidacta` (cubre `/autodidacta/[id]`) y `admin`. Todos con `EsqueletoDePantalla` (nuevo en `components/sistema/esqueleto.tsx`, la misma forma que ya usaba el de `(app)`) y su etiqueta. `(app)/loading.tsx` pasa al mismo componente. |
| Aviso largo en carga corta | `hooks/use-espera-larga.ts`: `true` recién a los 4 s. `EsperaDePreguntas` dice «Armando tus preguntas…» y, pasados 4 s, «puede tardar hasta medio minuto. No cierres esta pantalla.»; la corrección del TP, «Corrigiendo tu trabajo…» y después «puede tardar un momento». |

No se tocaron los demás avisos de espera (importar de Moodle, leer el programa o un examen, «Suele tardar hasta 1 minuto» por cuestionario del diagnóstico del docente): son operaciones que siempre tardan.

## Tests

- `tests/estados-de-carga.test.ts`: (1) cada ruta pesada tiene `loading.tsx` con el esqueleto del sistema y su `CARGANDO.<clave>`, y todas llevan etiqueta; (2) ningún girador queda solo sin nombre: los de la lista de botones (18, solo puede achicarse) y nada más; (3) las cuatro pantallas de arriba usan `CargandoConNombre`.
- `components/sistema/cargando.ls368.test.tsx`, `hooks/use-espera-larga.test.tsx` (umbral, carga corta que termina antes, inactiva) y `components/autodidacta/espera-de-preguntas.test.tsx` (corto al empezar, largo a los 4 s).
- Se actualizó `components/autodidacta/progreso-por-unidad.test.tsx`: ahora espera el texto corto al empezar.

## Textos para Mauro

En `CARGANDO` (`lib/textos.ts`): «Cargando tu espacio de docente…», «Cargando el grupo…», «Cargando la ficha del alumno…», «Cargando tu progreso…», «Cargando tus intentos…», «Cargando tu materia…», «Cargando el panel de administración…», «Cargando las opciones…», «Cargando los diagnósticos…», «Calculando el resumen del pago…», «Armando tus preguntas…», «Corrigiendo tu trabajo…». Los lee un lector de pantalla; solo el del resumen de pago se ve.

## Para decidir

- El `loading.tsx` de `teacher` cubre todas las pantallas del docente que no tienen el suyo (banco, tareas…) y dice «Cargando tu espacio de docente…». Si preferís uno por pantalla, es un archivo más cada una.
- Los 4 s del aviso largo son una constante (`ESPERA_ANTES_DEL_AVISO_LARGO_MS`); se cambia en un lugar.
- Los giradores dentro de botones no dicen nada propio: se apoyan en el nombre del botón. Si querés que anuncien «Guardando…», es otro ítem.

## Verificación

`npx vitest run` de lo tocado (hooks, autodidacta, sistema, curriculum-selector, pagos, history, diagnóstico, `estados-de-carga`, `regiones-vivas-montadas`, `sistema-de-diseno`, `titulos-de-pestana`, `exports-de-rutas`) con `--maxWorkers=2`: verde. `tsc` y eslint sin hallazgos. No se miró en el navegador.
