# LS504 · CP5: regresión e2e sin IA de `loop6/pre` (20–21/12)

**Qué se corrió:** `scripts/qa/regresion-sin-ia.mjs`. Son 123 de los 143 specs de `e2e/`, en 9 tramos de a 15 archivos, contra el dev server de staging en :3100 (worktree con `loop6/pre` en `92a06729`). Ese servidor no tiene claves de IA. Quedan afuera 20 specs: los 19 de LS504 (recorridos de personas y capturas, que necesitan IA o pisan capturas) y `bv7-recorrido`, que es el recorrido con IA real.

**Duró de 21:02 a 23:05 del 20/12.**

**Gasto de IA: cero.** `ai_usage_log` de staging marcaba 1277 filas y USD 3,747984 antes y después.

## Resultado

| | Tests |
|---|---|
| Pasaron | 286 |
| Fallaron | 35, en 25 archivos |
| Salteados | 52: los que piden IA real (`*_IA_REAL`) y los que dependen de un test anterior que falló |

Los 25 archivos con rojos se volvieron a correr uno por uno y quedaron clasificados en tres clases:

| Clase | Archivos | Qué es |
|---|---|---|
| **spec** | 14 | El spec había quedado viejo frente a un cambio deliberado de la app (CQ1, CQ2, CJ2, LS236, textos, nombres accesibles). Ya están arreglados y en verde. |
| **entorno** | 9 | Datos de staging o intermitencias, no la app. Ver abajo. |
| **app** | 2 | Bugs reales, que pasan a CP6 (arreglados). |

### spec (arreglados)

| Spec | Causa | Arreglo |
|---|---|---|
| `autodidacta`, `autodidacta-pase`, `bo2-menores-solos` | **CQ2:** la alumna de prueba de staging ya tiene 67 materias propias, así que el formulario de materia nueva y el `input[type=file]` no aparecen y el POST da 409. | Cada corrida crea y borra su propia alumna `stg-cp5-…` (`alumnaNueva` y `borrarAlumnaNueva` en `e2e/ayudas.ts`). Así esos specs ya no dejan materias en staging. |
| `bn1-sofi`, `ls25-alumno`, `bi6-agus`, `autodidacta`, `autodidacta-pase` | **CQ1:** el diagnóstico que el spec simula en el navegador no lleva el cobro firmado y el servidor no lo guarda. Sin diagnóstico no hay plan ni grilla. | `cobrarDiagnosticoComoAntes` anota un cobro viejo, que es la compatibilidad de CQ1. **Vence el 1/1/2027** (`ACEPTA_DIAGNOSTICOS_SIN_COBRO_HASTA`). Después hay que sembrar el resultado por SQL o generar con IA real. |
| `grafico`, `pista`, `tipos-moodle`, `bi6-agus` | **CJ2:** con la práctica del día hecha, el aviso dice «listo por hoy» y el botón de la práctica cambia. | `reabrirLaPracticaDeHoy` borra los resultados de hoy de la materia que se usa. |
| `ayuda` | **LS236:** la imagen lleva `alt=""` y la figura se nombra por su leyenda. | `getByRole('figure', …)` |
| `banco` | El texto pasó de «Sólo de…» a «Solo de…». | Texto corregido. |
| `ls53-accesibilidad-alumno` | Sin materias, el título es «Todavía no subiste ninguna materia.». | Se espera el formulario. |
| `ls17-foco` | El botón dice la tarea en su nombre accesible («Mandar a mi curso: …»). Si la tarea ya se mandó en otra corrida, la acción principal es «Volver a mandar la tarea». | Nombre por prefijo y las dos variantes. |

### entorno

| Spec | Causa |
|---|---|
| `docente-e-invitado`, `duplicar-tarea`, `ls17-foco`, `bs0b-invitado`, `origen` | **La prueba de la docente de los e2e (`stg-user-0008`) venció el 20/12 a las 13:10.** Desde ahí no puede generar, mandar tareas ni sumar alumnos. Se renovó en staging por 30 días (vence el 20/1/2027) y los cinco pasan. **Va a volver a pasar:** conviene que la siembra la renueve sola. |
| `ar2-accesibilidad` | El latido de «rindiendo ahora» dura 2 minutos. Volvió a correr 3/3 en verde. |
| `ci3-sugerencia` | ECONNRESET. Volvió a correr 8/8 en verde. |
| `informe-familia` | Falló dos veces seguidas, con dos `<h1>` iguales en la foto, y después pasó 2/2. Si vuelve a fallar, mirar `app/(entrada)/informe/[token]/page.tsx:68`. |
| `ls156-mirar` | «Entrar con mi email» aparece solo si el servidor tiene la clave de correo, y :3100 no la tiene. |
| `novedades` | La campanita de la alumna de prueba muestra 30 avisos como máximo (`lib/avisos-alumno.ts:203`). Con lo que acumularon las corridas, la novedad de noviembre quedó afuera. |
| `repasar-hoy` | El repaso de la alumna de prueba ya tiene 8 preguntas, una de respuesta corta. Sin IA esa queda «Sin calificar» y el bucle del spec se corta. Es el mismo efecto de datos acumulados. |

**Recomendación (no hecha):** la alumna de prueba de staging acumula materias, avisos e historial. Conviene darle una cuenta nueva, o limpiarla periódicamente, para los specs que todavía la usan.

### app → CP6

1. **El borrador de un cuestionario terminado sin sesión ni aula no se descartaba** (`components/results-screen.tsx`). El invitado del portal terminaba «Todo el programa» y, al volver a la materia, la capa de retomar («5 de 5 respondidas»), que desde CM6b ocupa toda la pantalla, tapaba la página entera. Viene de CL1 y CM6b, así que **está solo en `loop6`, no en `loop5`**. Arreglo: un efecto que descarta el borrador cuando el resultado no se encola. Tiene test.
2. **El foco no volvía a «Empezar tarea» al salir del cuestionario** (`e2e/teclado-capas.spec.ts`, LS400). La causa probable es que el botón se deshabilita al abrir y el foco cae al `<body>` antes de que la capa lo guarde. Arreglo en `hooks/use-devolver-el-foco.ts`: recuerda el último control enfocado y busca el reemplazo por `data-foco-id`. Tiene test.

## Cómo repetirla (la rutina, CS4)

Desde el worktree con la rama, con el servidor de `loop6` en :3100 (sin claves de IA). Un solo worker siempre (C148): los specs comparten la base de staging y el dev server.

```
E2E_BASE=http://localhost:3100 node scripts/qa/regresion-sin-ia.mjs --humo
E2E_BASE=http://localhost:3100 node scripts/qa/regresion-sin-ia.mjs --solo=banco,permisos
E2E_BASE=http://localhost:3100 node scripts/qa/regresion-sin-ia.mjs --comparar=<resumen.json anterior>
```

- **Cuándo:**
  - `--humo` antes de cada merge a `loop6/pre` que toque código de la app (20 specs, unos 20-25 min);
  - la completa (sin banderas) antes de abrir la PR de integración contra `main`, con `--comparar` contra la última (`test-results/regresion/resumen.json`; para la primera, el de CP5).
- **Qué hace solo:**
  - corre `preparar-staging-e2e.ts --env=staging --aplicar` (CS1) y corta si falla (`--sin-preparar` lo saltea y queda en el resumen);
  - cuenta `ai_usage_log` de staging (solo lectura) antes y después, lo guarda en `ia` del resumen y **sale con error si cambió**, aunque todo pase;
  - con `--comparar` imprime los archivos que pasaron a rojo, los arreglados y los que siguen.
- **Resúmenes:** la completa escribe `resumen.json`; el humo, `resumen-humo.json`; `--solo`, `resumen-solo.json`. `--desde=<n>` retoma la completa y no se combina con `--humo` ni `--solo`.
- Al terminar, `git checkout -- docs/capturas`.
