# LS473 · El texto de los links y botones dice a dónde va o qué hace (WCAG 2.4.4 y 2.5.3)

Sólo nombres accesibles; ningún texto visible cambió. Esto se apoya en LS201, LS337 (todo control tiene nombre) y LS373 (botones repetidos en listas con `conContexto`), que ya cubrían buena parte.

## 2.5.3 · Label in name

**Guardia:** `tests/etiqueta-en-el-nombre.test.ts` + `tests/lib/etiqueta-en-el-nombre.ts`, con el compilador de TypeScript. Para cada `<a>`, `<button>`, `Link`, `Boton`, `Button`, ítem de menú o pestaña con `aria-label`, compara el nombre con el texto visible: cada nombre posible tiene que contener algún texto visible posible (sin mayúsculas, acentos ni signos).

Entiende: textos literales; `T.x.y` resueltos contra `lib/textos` (alias del import o `const T = GRUPO.tareas` local); funciones de textos (`conContexto(...)`, `T.aria[accion](titulo)` probando todas las del objeto); plantillas; `+`, `?:`, `&&`, `||`. Lo que no puede saber de la fuente (`{nombre}`) lo compara por su propio texto: «`${nombre}` en el nombre» coincide con «`{nombre}` visible». `undefined` como nombre (sin `aria-label`) no cuenta. Los hijos `sr-only` no son visibles. Un botón sólo de ícono no tiene texto que comparar.

Resultado sobre el repo: **66 controles juzgados, 0 incumplimientos reales.** Hubo 6 coincidencias que el analizador no puede ver (van a la lista con su motivo: botones de sólo ícono con un spinner en una variable, una etiqueta que se arma con `para ? de(etiqueta, para) : etiqueta`, el chip del origen del tema, la palabra puesta en un hueco, la letra de una opción). 11 controles quedan sin juzgar (el nombre sale de una función que no es de textos); hay un tope que sólo baja.

Tests de la guardia: nombre que no contiene lo visible, mayúsculas/acentos/signos, ícono solo, `sr-only`, variable visible, nombre irresoluble, `undefined`, ternario por ramas, `section` fuera de alcance, alias de textos.

## 2.4.4 · Texto genérico repetido en una lista

Se barrió con otro analizador (`genericosEnListas`, misma carpeta): un control dentro de un `.map(...)` cuyo texto visible es una palabra suelta («Ver», «Editar», «Borrar», «Cerrar», «Copiar», «Reintentar», «Abrir», «Quitar»… 30 en total) y que no lleva `aria-label` ni `aria-labelledby`. Como LS373 ya había resuelto casi todo, quedaron pocos:

| Dónde | Qué se hizo |
| --- | --- |
| `components/weak-points-section.tsx` · «Ver» en la tarjeta de cada materia con puntos débiles | `aria-label={ETIQUETAS_ACCESIBLES.verDe(materia)}` → «Ver: Matemática» (nuevo en `lib/textos.ts`). Test en `components/weak-points-section.test.tsx` |
| `components/alumno/mis-aulas.tsx` · «Elegir varios temas» / «Cerrar» en cada grupo | `conContexto(texto, nombre de la materia)` → «Elegir varios temas: Matemática». Test: `components/alumno/mis-aulas.nombres.test.tsx` (dos grupos, dos nombres distintos que empiezan con lo visible) |
| `components/docente/acciones-de-cuestionario.tsx` (3 ítems del menú «⋯») | Sin cambio: el menú es de **un** cuestionario y su disparador lleva el título; los botones visibles de la fila ya llevan `aria-label` con el título. Quedan en la lista de aceptados con su motivo |

La guardia (`LS473 · texto genérico en listas`) falla si aparece uno nuevo y no está en la lista de aceptados; también falla si un aceptado ya no es hallazgo.

## Límites

- Sólo ve controles escritos en JSX con texto estático o de `lib/textos`. Un nombre o un texto que se arma con lógica propia queda sin juzgar (11 casos, con tope).
- «Genérico» es una lista de 30 palabras. Un botón repetido con una frase propia pero idéntica en todas las filas («Seguir con esta tarea») no se detecta.
- No se evaluó contra lector de pantalla ni con control por voz real: está por revisar a mano que decir «clic en Ver» en «Mis puntos débiles» elija uno solo (con dos materias, «Ver: Matemática» y «Ver: Física»; el control por voz de algunos sistemas pide desambiguar).

## Para Mauro

Nada: sin migraciones ni variables.
