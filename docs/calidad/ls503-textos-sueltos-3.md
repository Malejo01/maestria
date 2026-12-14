# LS503 · Textos sueltos, tercera tanda

Sigue a `ls496-textos-sueltos-2.md`. Cuatro archivos grandes pasan a 0 y salen de `SUELTOS` (17 a 13 archivos). Misma redacción; los movió un script que reescribe solo el texto del nodo JSX (o el atributo), sin tocar el resto, y se revisó el diff.

| Archivo | Textos | Bloque nuevo |
| --- | --- | --- |
| `components/quiz-engine.tsx` | 25 | `MOTOR_DEL_CUESTIONARIO` |
| `components/docente/mis-materias.tsx` | 18 | `MIS_MATERIAS_ARMAR` |
| `components/teacher-quiz-review.tsx` | 41 | `REVISION_DEL_CUESTIONARIO` |
| `components/curriculum-selector.tsx` | 31 | `ELEGIR_NIVEL_Y_MATERIA` |

`mis-aulas.tsx` ya estaba en 0 (LS487). Los plurales que ya variaban (alumno/s, intento/s, tema/s) pasaron a `contar`, con el mismo resultado; el resto es texto fijo. Nada de comportamiento cambió: solo se reemplazó el texto de un nodo por la clave.

## Para Mauro

- `MOTOR_DEL_CUESTIONARIO.si` sigue siendo «Si» sin tilde (el botón de confirmar de «Cambios sin guardar»). Movido tal cual; decidir si es «Sí».
- Mayúsculas inconsistentes que pasaron como estaban: «Volver al Editor» (arriba, `volverAlEditorTitulo`) y «Volver al editor» (abajo), «Editar Pregunta», «Respuestas Correctas».
- Textos nuevos: los cuatro bloques (ya existían escritos en el código).
