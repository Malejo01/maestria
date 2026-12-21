# BX5 · Progreso en un solo lugar: propuesta de diseño

Estado: propuesta (no implementada). Capturas en `docs/capturas/bx5-ux/` (no se commitean): `sr-*` es una alumna de staging (54 materias personales y 3 grupos), `cn-*` es otra cuenta de staging (7 materias, 1 grupo, sin resultados de materia). Anchos 1280 y 390, modo claro. No vi la pantalla de resultado de una práctica (hay que generar un cuestionario); la leí en código.

## Lo que hay hoy
- `/history` (`sr-history-1280.png`): pestañas «Lo que hice / Por tema / Errores que se repiten / Mis tips». Las prácticas de materia personal SÍ aparecen como filas sueltas («1 de 10 bien», sin nota), mezcladas con las tareas. Lo que falta es el estado por tema de cada materia.
- «Desaprobado 5,0 de 10» sale de `intento-del-historial.tsx:79` solo para filas con nota (tareas de grupo, `NOTA_DE_APROBACION = 6`, `answer-grading.ts:113`). Una práctica (`esPracticaSinNota`, `resultado-practica.ts:14`) y una materia personal (`intento.autodidacta`, `intento-del-historial.tsx:56`) ya NO muestran «Desaprobado». Hoy el problema real es: una tarea con 5 dice «Desaprobado» en rojo a un chico de 13 sin decir cuánto falta.
- `/autodidacta` (`sr-autodidacta-1280.png`): lista de materias («16 temas · Faltan 31 días · Abrir»). No dice cómo va ninguna.
- `/autodidacta/<id>` (`sr-materia-1134-*.png`): 2.500 px de alto a 1280. El progreso («Cómo vas en cada unidad») está AL FINAL, bajo el plan, el formulario de práctica y el simulacro. Con «Lo que ya sabés / Lo que tenés que reforzar» arriba, el mismo dato aparece dos veces.
- Hay dos «por tema» que no coinciden: la pestaña «Por tema» de `/history` sale de intentos de quiz («Poca práctica · Viene de 1 tarea», `progreso-por-tema.tsx:47`) y la materia sale de `autodidacta_resultados` («Bien / Regular / Flojo / Sin datos»). Mismas palabras, otros números.

## 1. Dónde vive el progreso (recomendación)
**`/history` es el lugar único para MIRAR; `/autodidacta/<id>` queda para HACER.** Razón: el alumno con cuenta ya tiene «Mi progreso» en la barra (en las capturas, con grupos o sin ellos); `/autodidacta` es una lista de entradas, no una pantalla de progreso. Hacerlo al revés obligaría a un alumno con grupos a buscar sus notas en «Me preparo solo».
- Nueva pestaña **«Mis materias»** en `/history`, primera si `calcularContextoAlumno` = `materias`, segunda si hay grupos. Se oculta sin materias (ver 4).
- En `/autodidacta/<id>` se mantiene «Cómo vas en cada unidad», pero se sube justo bajo «Para hoy» y la lista de `/autodidacta` gana una línea de estado. Cada materia de «Mis materias» enlaza ahí con «Abrir» (1 clic para practicar).
- Resultado: tareas en `/aulas`, todo lo demás que mide en `/history`. Alumno con cuenta pasa de 3 lugares a 1 (más un «Abrir» por materia).
- No se crea componente nuevo: se reusan `ProgresoPorUnidad` (`components/autodidacta/progreso-por-unidad.tsx:58`), `EstadoVacio`, `Insignia` y `Aviso` de `components/sistema/`.

## 2. Qué muestra cada bloque
**Pestaña «Mis materias»** (una tarjeta por materia activa, orden de `leerAutodidacta`: examen más cercano primero):
- Título: nombre de la materia. Línea 2: «Examen el 19/1 · faltan 31 días» (sin fecha: se omite).
- Barra + texto: «3 de 16 temas en Bien» (no es nota ni %). Debajo, chips con `Insignia`: «2 para reforzar», «11 sin datos».
- Los 2 temas más flojos con «Practicar este tema» (ya existe, ver `sr-materia-1134`).
- Despliegue «Ver temas por unidad» = `ProgresoPorUnidad` completo, con el vocabulario Bien / Regular / Flojo / Sin datos.
- Botón «Abrir la materia». Archivadas: línea final «Archivadas (N)».
- Textos propuestos para `MI_PROGRESO` en `lib/textos.ts`:
  - `pestanas.materias: 'Mis materias'`
  - `materias.titulo: 'Cómo vas en cada materia'`; `materias.detalle: 'Mirá en qué temas ya estás firme y en cuáles conviene practicar. No lleva nota.'`
  - `materias.temasBien: (b, t) => `${b} de ${t} temas en Bien``; `materias.aReforzar: (n) => n === 1 ? '1 para reforzar' : `${n} para reforzar``; `materias.sinDatos: (n) => `${n} sin datos todavía``
  - `materias.abrir: 'Abrir la materia'`; `materias.vertemas: 'Ver temas por unidad'`; `materias.sinPracticas: 'Todavía no practicaste. Con un diagnóstico o una práctica vas a ver cómo vas.'`

**Pestaña «Lo que hice»** (se mantiene): resumen + filas. Cambios: separar «Tareas» de «Prácticas» con un subtítulo cada uno (mismo `<ul>`), para que «x de y bien» no se mezcle con «3,0 de 10».
**«Por tema»**: dejar de llamarse igual. Propuesta: «Por tema» solo para tareas y prácticas libres, «Mis materias» para el temario del examen. Si en la implementación se unifican, hay que decidir una sola fuente (riesgo 2).

## 3. «Desaprobado»
- Prácticas y materias personales: ya sin nota, se mantiene (`results-screen.tsx:433-447`, rama `sinNota`). Es un caso a blindar con test, no a cambiar.
- Tareas de grupo (tienen nota real): sacar el rojo y la palabra seca. Reemplazo en `MI_PROGRESO`:
  - `desaprobado: 'Para repasar'` (etiqueta, tono `flojo`) y, al abrir, `notaMinima: 'Se aprueba con 6'`.
  - `aprobado` queda igual. Primaria: «Para repasar» ya es amable; no requiere variante.
- Nota 5,0 no pasa a verde: el color sigue distinguiendo aprobado/no, pero la etiqueta no sentencia.
- El diagnóstico sigue «No lleva nota».

## 4. Estados vacíos
- **Sin grupo, con materias**: pestaña «Mis materias» abierta, sin avisos de «no tenés tareas»; «Lo que hice» solo prácticas. (El `soloMaterias` de `page.tsx:28` ya lo cubre en el vacío.)
- **Con grupo, sin materias**: sin pestaña «Mis materias». En su lugar, al pie de «Lo que hice», un `Aviso` suave: «¿Tenés un examen? Armá tu materia y te mostramos cómo vas tema por tema.» con enlace a `/autodidacta`. Una línea, descartable; si nadie lo usa, es ruido, por eso no ocupa pestaña.
- **Sin nada** (cuenta nueva): `EstadoVacio` existente («Todavía no hiciste ningún cuestionario…») más dos botones: «Empezar a practicar» y «Preparar un examen».
- **Materia sin resultados**: tarjeta con `materias.sinPracticas` y «Hacer el diagnóstico» (visible en `cn-materia-*`). No usar «0 de 16» solo.
- **Invitado del portal**: no cambia. Su `/history` sigue siendo «Por tema» con la cookie (`page.tsx:40-50`) y no ve la pestaña nueva. La guardia debe ser `!viewer.isGuest` (ya separa ramas en `page.tsx:24`).

## 5. Datos que ya existen
| Bloque | Dato | Dónde |
|---|---|---|
| Lista de materias, fecha, N temas | `leerAutodidacta(userId)` | `lib/autodidacta-server.ts:51` (`MateriaPersonal` :36) |
| Hay materias (para mostrar la pestaña) | `tieneMateriasPersonales` | `autodidacta-server.ts:83` |
| Estado por tema y por unidad de UNA materia | `leerMateriaPersonal` → `estados` | `autodidacta-server.ts:155`, `:174-181`; `estadoPorTema` `lib/autodidacta.ts:45` |
| Bien/Regular/Flojo/Sin datos | `nivelDelTema`, `progresoPorUnidad` | `lib/autodidacta-progreso.ts:29`, `:63` |
| Qué cambió tras una práctica | `queCambio`, `cambiosDeLaPractica` | `autodidacta-progreso.ts:96`, `:119` |
| Resumen de varias materias en lote | Falta: hoy `leerMateriaPersonal` es de a una (3 consultas por materia). Hay un patrón de lote en `lib/progreso-compartido-server.ts:75-83` (usa `ANY(ids)`) | ver riesgo 1 |
| Contexto (grupos/materias) | `calcularContextoAlumno` | `lib/contexto-alumno-server.ts:16` |
| Filas de «Lo que hice», prácticas personales | `/api/quiz/history` (`es_autodidacta` :41/:126, `practicasPersonales` :204) | `app/api/quiz/history/route.ts` |
| Tareas de grupo y estado | `aulasDelAlumno(viewer)` | `lib/aulas-del-alumno-server.ts:15`; estados en `lib/classrooms-server.ts` |
| Nota y aprobación | `aprueba`, `NOTA_DE_APROBACION` | `lib/answer-grading.ts:113-117` |
| «Por tema» actual | `leerProgresoDelAlumno` | `lib/progreso-del-alumno-server.ts:32` |

Hace falta UNA función nueva: `leerResumenDeMaterias(userId)` (lote) que devuelva por materia `{id, nombre, fechaExamen, temasTotal, bien, reforzar, sinDatos, flojos: string[2]}`, reusando `estadoPorTema` y `nivelDelTema`. Endpoint nuevo `GET /api/student/materias-progreso` (como `/api/student/progreso`).

## 6. Riesgos
1. **Costo**: 54 materias en la alumna de staging, N+1 consultas. Hay que hacerlo en lote y paginar/limitar a las activas (el seed de staging es un caso extremo; un alumno real tiene 3-6).
2. **Dos vocabularios por tema** (Poca práctica / Bien·Regular·Flojo): si no se separan o unifican, el alumno ve el mismo tema con dos estados. Decisión de Mauro: unificar sobre `autodidacta_resultados` (incluye diagnóstico y simulacro) o aceptar dos.
3. **Pestañas ya largas a 390 px** (4 pestañas, `PESTANA_TACTIL`): una quinta se desplaza horizontal. Mitigar con `Desplazable` (`components/sistema/desplazable.tsx`) y probar foco/teclado.
4. **«Para repasar» en tareas**: cambia lo que el docente ve en capturas y manuales; los tests de `intento-del-historial.test.tsx` y `tests/` que busquen «Desaprobado» fallarán (hay que actualizarlos).
5. **Privacidad**: «Compartir con tu profe» (`progreso-compartido-server.ts`) debe seguir diciendo qué se comparte; la pestaña nueva no debe sugerir que el docente ve estos números.
6. **Portal y rama de invitado**: la ruta `/history` es pública para el invitado; probar que `Mis materias` no se filtra a la rama `isGuest`.
7. **Prácticas sin datos de materia en capturas**: no vi el resultado de una práctica con IA; el criterio de aceptación debe incluir captura de ese resultado a 390 px.

## Mejor impacto/esfuerzo
1. Cambiar «Desaprobado» a «Para repasar» + «Se aprueba con 6» (solo textos y una clase; bajo esfuerzo).
2. Línea de estado por materia en `/autodidacta` («3 de 16 temas en Bien · 2 para reforzar») con la función en lote.
3. Pestaña «Mis materias» en `/history` reusando `ProgresoPorUnidad`.
