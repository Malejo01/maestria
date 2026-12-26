# EQB10.1 · e2e de B contra staging (:3400), 22/12/2026

Rama `loopB/integracion`, dev server de staging en `http://localhost:3400` (`E2E_BASE`), `--workers=1`, tramos de 5 a 8 specs.
La lista sale de `git log --grep=EQB origin/main..loopB/integracion`: 38 archivos, 37 specs más `e2e/ayudas.ts` (ayuda, no es spec).
Sin IA real: los specs simulan la generación (`page.route`) y el servidor no tiene claves. Los que piden IA real o un docente sembrado aparte se saltean.

## Conteo (estado final)

| Resultado | Specs |
|---|---|
| Verde | 25 (6 de ellos estaban en rojo y se arreglaron) |
| Rojo | 1 (`ar1-monica`: app) |
| Salteado | 11 |

## Tabla por spec

| Spec | Resultado | Nota |
|---|---|---|
| aa4-registro | salteado | falta `AA4_ID` / `AA4_PDF` (docente recién creado) |
| ac8-modalidad | salteado | falta `AC8_CURSO_ID` |
| ad4-salto | salteado | falta `AD4_ID` |
| af7-recorrido | verde (1 de 3) | «mi progreso» verde; los 2 recorridos de docente se saltean: faltan `AF7_PARTICULAR_ID` / `AF7_CURSO_ID`. La primera corrida falló en `entrarConId` (ingreso dev), la segunda pasó: intermitencia de arranque (entorno) |
| ai6-mails | salteado | falta `AI6_ID` (y la válvula de mails) |
| ak4-recorrido | salteado | falta `AK4_DOCENTE_ID` |
| al4-humo | verde | 3/3 |
| am5-revisar | verde | |
| ar1-laura | verde | rojo 2 veces dentro del tramo (timeout esperando «Mandar la tarea» tras «Listo: guardar»), verde 2 de 2 sola y sin tocar el spec: **entorno** (intermitencia/carga de la máquina) |
| ar1-martin | verde | |
| ar1-monica | **rojo: app** | ver abajo |
| as1-reintentar | salteado | falta `AS1_DOCENTE_ID` |
| aw4-hitos | verde (2 de 3) | el 3.º (`/admin/embudo`) se saltea: falta `AW4_ADMIN_ID` |
| banco | verde | |
| bf2-carla | rojo → verde | **spec**: «Hoy» ya no dice «<nombre> entregó la tarea esta semana.» (EQB4.1 / EQB9.5: «1 de 1 entregó «Tarea»»). Se espera esa frase |
| bm3-accesibilidad-docente | rojo → verde | **spec**: la tarea sembrada ya está mandada, así que el botón es «Mandar de nuevo: …» (EQB4.3), no «Mandar a …». Regex `/^Mandar (a \|de nuevo)/`. También cayó un `page.goto` con `ERR_ABORTED` una vez (entorno) |
| bo4-tipos | verde | 6/6 |
| bo5-banco-a-tarea | rojo → verde | **spec**: (1) el aviso ahora es «Cargamos las 2 preguntas…» (EQB3.4); (2) con las del Banco enteras ya no hay «Generar la tarea» ni IA: el botón es «Armar la tarea» y va directo a «Revisá y aprobá (2)». El spec ahora lo comprueba y exige que no se pida `/api/generate-quiz` |
| bp-laura | salteado | IA real (`BP_IA_REAL`) |
| bp-martin | salteado | IA real |
| bp-monica | salteado | IA real (2 tests) |
| ce2-del-flojo-a-la-tarea | verde | 3/3 |
| ce5-seguimiento | rojo → verde | **spec**: desde EQB9.5c «Ver quién entregó» abre el grupo y la tarea que nombra la frase (ya no «ninguna»), y la planilla de esa tarea ya está abierta (no hay «Ver quién la hizo» que tocar). Se espera `tarea` en la URL y el título «Quién hizo «…»» |
| cm4-avisos-al-armar | verde | |
| cq6-repaso-desde-una | verde | 3/3 |
| docente-e-invitado | verde | 4/4 |
| ensayo | verde | |
| g1-recorrido | salteado | IA real (`G1_IA_REAL`) |
| ls171-capturas | verde | capturas a `test-results/capturas` (no tocó `docs/`) |
| ls17-foco | verde | 4/4 |
| ls56-docente | verde | 6/6 |
| ls73-teclado-docente | verde | |
| planilla | verde | |
| primera-profe | verde | |
| primer-uso | salteado | falta `PRIMER_USO_ID` |
| qa-l6pre-lcp | verde | |
| tipos-moodle | rojo → verde | **spec**: en F7 `getByRole('textbox').first()` agarraba «Otra cantidad» de la página que queda detrás de la capa del cuestionario; ahora `textbox` con nombre `/^Tu respuesta/` |

## Rojo de app (1)

**`ar1-monica` · la demo («Ver la demo») se corta en el paso 6 de 8 en el celular (390 px).**

- Pasos: docente particular nuevo, viewport 390 × 844 → menú de la cuenta → «Ver la demo» → «Siguiente» hasta el paso 5 («Ver quién la hizo», que lo abre solo) → «Siguiente».
- Esperado: el paso 6 señala las casillas de preguntas de cada alumno («Cada cuadradito es una pregunta…») y la demo sigue hasta el 8.
- Pasó: el globo muestra «Paso 6 de 8 · No vemos ese botón en esta pantalla. Puede que primero haga falta elegir algo…» con solo «Seguir»; el spec espera «Siguiente» y no lo encuentra.
- Causa probable (de lectura, no probada con un arreglo): el paso 6 apunta a `data-recorrido="grupo-preguntas"` (`lib/demo-pasos.ts:34`), que vive en la primera fila de «En vivo» (`components/docente/grupo/en-vivo.tsx:193`). Desde EQB2.2 «En vivo» está plegado por debajo de `sm` cuando no hay nadie rindiendo (`en-vivo.tsx:245-247`, `max-sm:hidden`), y la demo no tiene a nadie rindiendo: el ancla existe pero está oculta.
- Efecto: en el celular, la demo guiada se corta a la mitad para todo docente nuevo. En escritorio no se ve porque `sm` no oculta nada.
- Ítem nuevo sugerido: que el paso de la demo despliegue «En vivo» (o que el recorrido salte/espere el ancla visible), con test del paso a 390.

## Cambios en specs (solo `e2e/`)

`bf2-carla`, `bm3-accesibilidad-docente`, `bo5-banco-a-tarea`, `ce5-seguimiento`, `tipos-moodle` (rojo → verde, cada uno corrido de nuevo). `ar1-laura` figura como modificado en el árbol solo por fin de línea: su contenido es el mismo del commit.
Sin commit: quedan en el árbol de la carpeta principal para que el lead los pase a su rama `tanda-eqb10/…`.

## Datos de staging

Los specs crean y borran sus propios datos (docentes `stg-…`, materias «E2E …», invitados). No se corrió el seed ni `preparar-staging-e2e`. No se creó nada a mano con prefijo `eqb-`/`EQB`.
Si una corrida cortada dejó restos con prefijo «E2E ·» o `stg-ar1-/stg-bo5-/stg-ce5-/stg-ls171-`, los borra `scripts/limpiar-staging.ts` (no se corrió).

## No se pudo probar

- Los 11 salteados: 6 piden un docente creado aparte (`*_ID`), 1 el admin de prueba (`AW4_ADMIN_ID`), 4 IA real (bp-*, g1).
- No se midió `ai_usage_log` antes/después (el método de LS504 lo hace con `scripts/qa/regresion-sin-ia.mjs`); el servidor :3400 no tiene claves de IA y los specs simulan la generación.
