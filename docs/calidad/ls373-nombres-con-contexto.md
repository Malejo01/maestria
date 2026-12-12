# LS373 · Enlaces y botones con nombre que se entiende fuera de contexto

Rama `ls/ls373-nombres-con-contexto`. Un lector de pantalla que lista los controles de una página oye solo el nombre de cada uno: en una lista, «Borrar, Borrar, Borrar».

## Qué se revisó

Los botones y enlaces con un texto genérico (Ver, Abrir, Editar, Borrar, Quitar, Cerrar, Reabrir, Duplicar…) en `app/` y `components/`, y cuáles se repiten una vez por tarea, grupo, alumno, reporte o pregunta.

**Ya tenían contexto** (no se tocaron): banco de preguntas (editar y borrar), materias (`editar(etiqueta)`), revisar cuestionario (`aria.editar(n)`), quitar de la planilla y de «Mis alumnos», fichas (`deAlumno`), gasto de anuncios, tarjeta de grupo (`abrir`, `copiarLink`), menú «Más» de tareas, y los enlaces donde el nombre ya está dentro del enlace (autodidacta, admin/programas, «Correctas · Ver» de resultados).

**No hace falta**: botones únicos en pantalla (diálogo de detalle de la materia, «Ver más» del historial, «Ver lo que leímos»).

## Qué se cambió

Una función nueva, `ETIQUETAS_ACCESIBLES.conContexto(accion, de)`, da «Acción: de qué». Empieza por el texto visible (WCAG 2.5.3) y lo visible no cambia. También `deLaPregunta(n)`.

| Lista | Botones |
|---|---|
| Grupos cerrados (`mis-grupos.tsx`) | Reabrir, Borrar: nombre del grupo |
| Tareas (`mis-tareas.tsx`) | Mandar / Revisá y aprobá, Seguir revisando, Borrar borrador, Corregir tipos: título de la tarea |
| Tareas del grupo (`tareas-del-grupo.tsx`) | Ver cómo van / Ver quién la hizo / Ocultar, Cerrar, Reabrir, Duplicar, Quitar: título de la tarea |
| Alumnos que todavía no entraron (`mis-alumnos.tsx`) | Ver su link: nombre |
| Buzón de reportes (`buzon-de-reportes.tsx`) | Abrir / Cerrar: quién lo mandó |
| Revisión del cuestionario (`teacher-quiz-review.tsx`) | Editar (aviso de tipo incoherente): pregunta N |

## Tests

- `tests/nombres-con-contexto.test.ts`: la función, y una guardia por lista y botón que exige `conContexto(` con ese texto (si se saca el contexto, falla).
- Tres suites existentes buscaban el nombre exacto («Cerrar tarea»); ahora buscan «empieza con» (`tareas-del-grupo.test.tsx`, `mis-tareas.test.tsx`, `teacher-quiz-review.test.tsx`).
- `components/docente`, `components/admin`, revisión del cuestionario, `regiones-vivas-montadas`, `sistema-de-diseno` y el nuevo: 85 archivos, 742 verdes (`--maxWorkers=2`). `tsc` y eslint sin hallazgos. No se probó con un lector de pantalla.

## Textos para Mauro

Solo el formato: «Reabrir: Matemática 3.º A», «Cerrar tarea: Fracciones», «Editar: pregunta 2». Lo oye un lector de pantalla; lo visible no cambia.

## Pendiente

No hay guardia que busque botones genéricos nuevos: es difícil distinguir los que están en una lista de los únicos. La guardia protege los ya corregidos.
