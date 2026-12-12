# LS449 · Los avisos de éxito (12/12/2026)

Se barrieron los `toast({ … })` de `app/`, `components/` y `hooks/` (76 llamadas) y se revisaron los que siguen a una acción que salió bien: guardar, exportar, unirse, aplicar.

## Textos cambiados (para que Mauro los apruebe)

Todos pasan a `AVISOS_DE_EXITO` en `lib/textos.ts` (nuevo bloque, junto a `ERRORES`).

| Dónde | Antes | Ahora |
|---|---|---|
| Panel de tareas: exportar a Moodle (`use-panel-docente.ts`) | «Exportacion lista» / «Se descargo archivo.xml» (sin tildes) | «Exportación lista» / «Se descargó archivo.xml» |
| Diálogo de compartir (`subject-content.tsx`) | literal, mismo texto con tildes | el mismo texto, desde textos |
| Mandar una tarea al grupo: exportar (`mandar-tarea-al-grupo.tsx`) | `PAGINA_DEL_GRUPO.elegirTarea.exportacionLista` / `seDescargo` | un solo texto compartido por los tres lugares (se borraron esas dos claves) |
| Unirse a un grupo con el código (`mis-aulas.tsx`) | título «Listo» + «Ya estás en 3.º A.» (dos líneas) | una línea: «Ya estás en 3.º A.» |
| Guardar una tarea revisada (`teacher-quiz-review.tsx`) | «Cuestionario guardado» / «12 preguntas.» (con «1 preguntas») | igual, con el plural bien: «1 pregunta.» |
| Guardar con copia (`teacher-quiz-review.tsx`) | «Guardado como copia» / «El original quedó intacto con los intentos ya rendidos. 2 asignación(es) ahora usan la versión nueva.» | «Guardado como copia» / «El original quedó intacto, con los intentos ya rendidos. 2 tareas mandadas usan la versión nueva.» (con 0: solo la primera frase; con 1: «1 tarea mandada usa…») |
| Materia editada (`teacher-subject-wizard.tsx`) | «Materia actualizada» / texto armado en el componente | mismo texto, armado en textos (`actualizadaDetalle`) |

Para revisar: «Cuestionario guardado» sigue diciendo «cuestionario» (no «tarea»). El error de ese mismo flujo dice «No pudimos guardar el cuestionario»; cambiar uno sin el otro los deja desparejos. Si se prefiere «tarea», hay que cambiar los dos juntos. Lo dejé como estaba.

## Lo que ya estaba bien (en textos, corto, con voseo)

Materia creada («Materia creada» / «Lengua · 4 unidades. Ya podés armar tareas.»), valoración guardada, sugerencia aplicada, vista previa lista, tipos corregidos, «Guardado» del área de la materia. No se tocaron.

## Un aviso por acción

- Revisé los archivos que tienen un toast de éxito y una región viva (`role="status"` o `aria-live`): `mis-aulas.tsx`, `teacher-subject-wizard.tsx`, `mandar-tarea-al-grupo.tsx` y `subject-content.tsx`. Las regiones de esos archivos anuncian carga o progreso, no el éxito: no hay un toast más una línea que digan lo mismo.
- Guardar una tarea revisada: `onSaved` en `mis-tareas.tsx` y `revisar-tarea.tsx` solo actualiza el estado, no suma otro aviso. En el flujo de `revision-en-vivo.tsx` (con «Tu cuestionario está guardado» en línea) el toast no se dispara; BD12 ya lo había resuelto.
- Copiar un link o un mensaje (`copiar-tu-link`, `boton-whatsapp`, `compartir-informe`, `compartir-programa`, etc.) no usa toast: cambia el rótulo del botón o escribe una línea en el lugar. Lo dejé así.

## Guardia

`tests/avisos-en-textos.test.ts`: ningún `toast({ title/description })` con literal fuera de textos. Lista con motivo y tope de los avisos de **error** que todavía lo tienen (el tope solo puede bajar): `mis-aulas.tsx` (4), `results-screen.tsx` (4), `subject-content.tsx` (6), `use-panel-docente.ts` (1), `explanation-modal.tsx` (1), `teacher-quiz-review.tsx` (4). Los de éxito no están en la lista: no tienen ninguno. El conteo es aproximado (cuenta el literal directo o el que sigue a un `?`), así que algún literal dentro de una expresión más larga puede escaparse.

## Tests

`npx vitest run … --maxWorkers=2` sobre los archivos tocados (27 archivos, 193 tests) en verde; tsc limpio.
