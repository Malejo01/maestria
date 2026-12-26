# L8-1 · Regresión e2e sin IA sobre el merge A+B (26/12)

**Qué se corrió:** `scripts/qa/regresion-sin-ia.mjs` completa, en 12 tramos y con un worker, contra el dev server de staging en `:3100` (rama `loop8/pre`, sin claves de IA). Son **175 archivos** de `e2e/`; el runner deja afuera 21, los de IA real y los de capturas. `cy4`, `cc1` y el caso B de `cq3` entran en la lista y se saltean solos. Duró de 14:10 a 16:45.

## Resultado

| Corrida completa | Tests |
|---|---|
| Pasaron | 517 |
| Fallaron | 25, en 22 archivos |
| Salteados | 118: los que piden IA o variables, y los que dependen de un test anterior que falló |

Cada archivo en rojo se volvió a correr solo, salvo `com4d` y `com5`, que esperan la pasada con sus variables.

| Causa | Archivos | Estado |
|---|---|---|
| Test viejo | 15 | Arreglados en el spec; cada uno da verde corrido solo |
| Inestable | 5 | Verdes al re-correr, sin cambios |
| Faltan variables (segunda pasada) | 2 | **Pendiente** |
| App | 0 | — |

**IA:** costo sin cambios (USD 5,02376 antes y después). `ai_usage_log` pasó de 1869 a 1872 filas: 3 filas sin costo con modelo `eqc-b-simulado`, del equipo B, que usa el mismo staging. El runner marca la corrida como fallida por el cambio de filas. El conteo cubre la corrida completa, no las re-corridas, que fueron contra el mismo server sin claves.

`ar2-accesibilidad` (del equipo B) pasó en esta corrida completa, una sola vez.

## Fallas

«De» es el equipo cuyo cambio produjo la falla.

| Archivo (`e2e/*.spec.ts`) | Falla | ¿Se repite al re-correr? | Causa | De |
|---|---|---|---|---|
| `an3-inicio` | No está «Agregar alumno»; después, «Elegí una materia» no es `h2` | Sí | Test viejo: con modalidad curso el segundo acceso es «Crear curso» (EQB29.2) y el título es `h1` | B |
| `az-primera-vez` | No está «Entrar al grupo» | Sí | Test viejo: dice «Entrar al curso» (EQB28.3/EQB31.1) | B |
| `ls65-invitado-a-cuenta` | No está «Entrar al grupo» (390 y 1280) | Sí | Test viejo: igual que el anterior | B |
| `cg6-mandada` | Dice «Cerrada en» y no «Mandada a»; después, «2 cursos» y no «2 grupos» | Sí | Test viejo: el cierre fijo era el 25/12/2026 y ya pasó (ahora 25/12/2027); vocabulario «curso» | fecha y B |
| `cl3-mas-erradas` | No está «Las que más erraron» como `h4` | Sí | Test viejo: con «Quién hizo» arriba es `h3` (EQB25.1) | B |
| `cn3-incorrecta-mas-elegida` | Igual | Sí | Test viejo (EQB25.1) | B |
| `cq5-quienes-erraron` | Igual | Sí | Test viejo (EQB25.1) | B |
| `cr3-como-respondieron` | Igual | Sí | Test viejo (EQB25.1) | B |
| `cs6-datos-largos` | Igual | Sí | Test viejo (EQB25.1) | B |
| `cq6-repaso-desde-una` | No está «La tarea ya está en el grupo/curso» | Sí | Test viejo: la docente particular lee «en la materia» (EQB16.2) | B |
| `cv3-chips-de-mis-alumnos` | No está el chip con el tema exacto | Sí | Test viejo: el chip dice «Bien: …» y «Flojo: …» (EQB15.3) | B |
| `ls17-foco` | No está «Todavía no tenés alumnos en esta materia» | Sí | Test viejo: con curso dice «Este curso todavía no tiene alumnos» (EQB27.3c) | B |
| `ls56-docente` | Al reabrir «Crear materia» o «Editar materia» no arranca en el primer paso ni en el temario | Sí | Test viejo: lo sin guardar se ofrece con «Seguir donde quedé» o «Empezar de nuevo» (EQB29.3). Además «Entrar al curso» | B |
| `ls73-teclado-docente` | Con Tab no llega a «Ver quién falta» | Sí | Test viejo: si no falta nadie dice «Ver quién la hizo» (EQB40.3) | B |
| `novedades` | La campanita no trae «Lo nuevo de noviembre» | Sí | Test viejo: la novedad es del 23/11 y la campanita muestra 30 días | fecha |
| `bw5-tp-por-consignas` | No encontró «Trabajo práctico» | No | Inestable | — |
| `cq3-tp-siete-dias` | Dos `[data-practicar-plegado]` a la vez | No | Inestable | — |
| `moodle-xml` | No llegó la descarga | No | Inestable | — |
| `grafico` | No encontró «Práctica de hoy» | No | Inestable. Alumno en la app: para B | — |
| `pista` | No encontró «Práctica de hoy» | No | Inestable. Alumno en la app: para B | — |
| `com4d-pases-del-instituto` | No están los pases | sin re-correr | El server no tiene sus variables | — |
| `com5-tope-del-basico` | No aparece el texto del tope | sin re-correr | El server no tiene sus variables | — |

## Para tener en cuenta

- `novedades`: desde el 23/12 el caso de la campanita solo comprueba que la novedad vencida **no** está. Vuelve a comprobar que sale una sola vez cuando haya una novedad nueva y se actualice el spec.
- `az-primera-vez` y `ls65-invitado-a-cuenta` son del alumno en la app, que ahora es del equipo B. El arreglo es solo del texto que busca el spec.

## Segunda pasada (pendiente)

Server reiniciado con las variables de siempre más `MAESTRIA_PILOTO_GRATIS_HASTA=2020-01-01`, `MAESTRIA_BASICO_TOPE=1`, `MAESTRIA_PRECIO_PASE_MESA_MATERIA=4000`, `MAESTRIA_PRECIO_PASE_MESA_TODAS=8000`, `MAESTRIA_PRECIO_PASE_CUATRIMESTRAL=12000` y `MAESTRIA_DESCUENTO_INSTITUTO_PCT=25` (montos inventados).

```
E2E_BASE=http://localhost:3100 node scripts/qa/regresion-sin-ia.mjs --solo=com4d-pases-del-instituto,com5-tope-del-basico --sin-preparar
```
