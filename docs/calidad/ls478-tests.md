# LS478 · La suite más rápida, sin perder cobertura

Medido en Windows con `npx vitest run --maxWorkers=2 --reporter=json` (1.043 archivos, 11.144 tests), antes y después, con la máquina cargada por otros agentes.

## Dónde se va el tiempo

La suma de lo que tarda cada archivo en correr sus tests es chica: **427 s** de los 1.311 s de pared (2 workers = 2.622 s de worker). Casi el 80 % es costo fijo por archivo, no de los tests: arrancar el proceso, cargar el entorno (**jsdom ≈ 2 s por archivo**, 268 archivos), importar el módulo (lucide, framer-motion, radix…) y cargar el archivo de preparación. Por eso el top 25 no se parece a lo que uno espera: no hay esperas reales (`setTimeout`/`waitFor` largos) ni compilaciones de TypeScript repetidas por test; hay dos guardias mías que re-analizaban cada archivo una vez por pantalla, y un archivo de preparación que cargaba Testing Library en los 775 archivos que no la usan.

## Qué se arregló

| Cambio | Archivos | Efecto medido |
|---|---|---|
| `tests/encabezados.test.ts` y `tests/landmarks.test.ts` (LS411/LS418): cada archivo de `app/` y `components/` se parseaba con TypeScript una vez por cada pantalla que lo importa, y dos veces por pantalla (una por prueba). Ahora el resultado de `importados`, de `nivelesDeEncabezados` / `contarMains` / `etiquetasDeNav` y la lectura de cada archivo se guardan dentro del archivo de prueba (`memo`). Los asserts, los nombres de los tests y las listas de excepciones son los mismos. | 2 | 22,7 s → 6,1 s y 22,7 s → 9,9 s; a solas, 68 s de trabajo → 18 s |
| `tests/setup-vitest.ts`: `@testing-library/dom` se importa solo si el archivo tiene DOM (`typeof document !== 'undefined'`). Los ~775 archivos de lógica pura corren en `node` y no la usan. Los 268 archivos con `// @vitest-environment jsdom` configuran el mismo `asyncUtilTimeout: 5000` de siempre. | 1 (afecta a todos) | A/B sobre 96 archivos de `lib/` (todos en `node`): «setup» **43,7 s → 1,6 s**, duración total **70,4 s → 55,3 s (−21 %)** |
| `components/docente/primeros-pasos.test.tsx`, AT5: la última comprobación leía el recorrido justo después de que se dibujaba el «2 de 5», antes de que corriera el efecto que lo cierra; con la máquina cargada fallaba (lo hizo en dos de las últimas cuatro corridas completas). Ahora la misma comprobación va dentro de `waitFor`. | 1 | quita el rojo intermitente; no cambia qué se prueba |

No se tocó `vitest.config.ts`.

## Top 25 de archivos más lentos (segundos por archivo, solo el tiempo de sus tests)

| # | Archivo | Antes | Después |
|---|---|---|---|
| 1 | `tests/encabezados.test.ts` | 22,7 | 6,1 |
| 2 | `tests/landmarks.test.ts` | 22,7 | 9,9 |
| 3 | `app/(app)/history/historial-cliente.test.tsx` | 19,5 | 21,7 |
| 4 | `components/teacher-subject-wizard.test.tsx` | 13,7 | 15,3 |
| 5 | `components/autodidacta/trabajo-practico.test.tsx` | 9,1 | 9,3 |
| 6 | `components/teacher-quiz-review.test.tsx` | 7,7 | 7,7 |
| 7 | `components/docente/banco-con-armado.test.tsx` | 7,3 | 8,1 |
| 8 | `components/docente/revision-en-vivo.test.tsx` | 5,5 | 6,0 |
| 9 | `tests/permisos/rutas-ajenas.test.ts` | 5,1 | 10,0 |
| 10 | `tests/titulos-de-pagina.test.ts` | 5,0 | 5,7 |
| 11 | `tests/movimiento.test.ts` | 4,8 | 6,8 |
| 12 | `app/api/ids-fuera-de-rango.test.ts` | 4,4 | 4,4 |
| 13 | `components/share-quiz-dialog.test.tsx` | 4,3 | 4,9 |
| 14 | `components/docente/grupo/tareas-del-grupo.test.tsx` | 4,3 | 4,8 |
| 15 | `tests/cuerpos-basura.test.ts` | 4,2 | 4,3 |
| 16 | `components/caparazon/buscador-de-la-barra.test.tsx` | 3,8 | 5,4 |
| 17 | `components/caparazon/menu-usuario.test.tsx` | 3,7 | 5,1 |
| 18 | `tests/cargando-ls391.test.tsx` | 3,7 | 3,3 |
| 19 | `tests/fechas-en-un-solo-lugar.test.ts` | 3,7 | 7,2 |
| 20 | `tests/enlaces-externos.test.ts` | 3,7 | 9,4 |
| 21 | `components/docente/mis-materias.test.tsx` | 3,4 | 4,4 |
| 22 | `app/api/teacher/ids-fuera-de-rango.test.ts` | 3,4 | 4,7 |
| 23 | `scripts/qa/run-agents.qa.test.ts` | 3,3 | 3,5 |
| 24 | `components/quiz-engine.test.tsx` | 3,3 | 4,0 |
| 25 | `tests/xss.test.ts` | 3,0 | 5,0 |

## Totales (las dos corridas completas)

| | Antes | Después |
|---|---|---|
| Archivos / tests | 1.043 / 11.144 | 1.043 / 11.144 |
| Rojos | 0 | 1 (AT5, arreglado después; pasa) |
| Suma de los tiempos por archivo | 427 s | 479 s |
| Pared (2 workers) | 1.311 s | 1.500 s |

**Los totales de la corrida «después» no sirven como medida.** Esa corrida coincidió con un `tsc`, `eslint` y el trabajo de otros agentes en la máquina: los archivos que no toqué (la mayoría de la lista de arriba) tardaron entre 10 % y 100 % más que en la primera. Lo que sí es comparable son las mediciones A/B de la tabla de cambios, hechas una tras otra en las mismas condiciones. Para ver el efecto sumado hay que correr la suite entera dos veces seguidas sin otra carga (el ahorro esperado por la preparación es del orden de **3 min de pared** (0,44 s por archivo de  × ~775 archivos ÷ 2 workers) más ~35 s de las dos guardias.

## Lo que se probó y no se hizo

- **`--pool=threads`** en lugar de procesos: sobre 138 archivos, 288 s → 275 s (−4 %), mismos resultados. No justifica cambiar la configuración (y `process.chdir`, usado por algún test, no anda en threads).
- **Quitar el DOM a los tests que no lo usan**: de los 268 archivos con jsdom, ninguno pasa un filtro de «no toca `document`, `window`, Testing Library…»; todos lo necesitan.
- **Pasar las ~100 guardias que recorren el repo a `tests/lib/fuente`**: el top muestra que las que ya lo usan (movimiento, títulos de página) no son más rápidas que las que no, y ninguna sin él pasa de 4 s. La ganancia sería de décimas por archivo en esta máquina; en CI (Linux, sin antivirus) menos. No se hizo para no tocar ~100 archivos por nada medible.
- **Los 15–20 s de `historial-cliente`, `teacher-subject-wizard`, `trabajo-practico`**: el tiempo está en el primer render de componentes grandes en jsdom y en tipear textos largos; no hay esperas reales que reemplazar por fake timers. No se tocaron.
- **`isolate: false`** para los tests en `node`: sería el ahorro grande (los módulos se comparten entre archivos), pero un `vi.mock` o un estado de módulo de un archivo se filtra al siguiente. No es seguro sin una pasada de revisión de los 775 archivos. Lo dejo anotado como la palanca siguiente, en un `projects` separado para lo puro.
- **CI**: en Linux el costo de jsdom y de importar es bastante menor que en esta máquina Windows con antivirus; la ganancia de los cambios de arriba allí es menor que la medida acá.
