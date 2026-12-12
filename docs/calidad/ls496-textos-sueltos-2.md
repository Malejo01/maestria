# LS496 · Textos sueltos, segunda tanda

Sigue a `ls488-textos-sueltos.md`. Se movieron a `lib/textos.ts`, con la misma redacción, todos los textos sueltos de seis archivos; quedan en 0 y salen de `SUELTOS` en `tests/textos-en-un-solo-lugar.test.ts` (23 archivos pasan a 17).

| Archivo | Textos | Bloque nuevo |
| --- | --- | --- |
| `components/feedback-button.tsx` | 8 | `REPORTAR_PANEL` |
| `components/quiz-answer-inputs/numeric-input.tsx` | 11 | `RESPUESTA_NUMERICA` |
| `components/explanation-modal.tsx` | 15 | `EXPLICACION_Y_REVANCHA` (y `TEXTOS_SUELTOS` para «Tu respuesta» / «Respuesta correcta», que ya existían) |
| `components/subject-content.tsx` | 6 | `ELEGIR_TEMAS_DE_LA_MATERIA` (y `TEXTOS_SUELTOS.generarCuestionario`) |
| `components/results-screen.tsx` | 16 | `PANTALLA_DE_RESULTADOS` |
| `components/classroom-student-dialog.tsx` | 12 | `FICHA_DEL_ALUMNO_EN_EL_GRUPO` |

`answer-recap.tsx` ya estaba en 0 desde LS488.

Cuatro textos con cantidad pasaron a función: «N de M correctas», «N% de aciertos», «N tema(s) seleccionado(s)» (con `contar`, mismo resultado) y «Cuestionarios resueltos (N)» / « · intento N».

## Para Mauro

- Sin cambios visibles. Los tests que buscan el texto lo siguen encontrando por lo que se ve en pantalla; no hubo que cambiarlos.
- `RESPUESTA_NUMERICA` guarda frases partidas en pedazos (`noEntendimos`, `conPunto`, `comoFraccion`…) porque los ejemplos van en `<code>` en el medio. Es correcto para el castellano de hoy; para traducir a otro idioma habría que pasarlas a una función que reciba los ejemplos.
- Textos nuevos: los de los seis bloques de arriba (todos ya existían escritos en el código).
- Texto con un error de plural que ya estaba: «1 de 1 correctas» (un cuestionario de una pregunta). Quedó en `EXCEPCIONES` de `tests/textos-plurales.test.ts` con el motivo; arreglarlo es cambiar la redacción, y eso lo decide Mauro.
