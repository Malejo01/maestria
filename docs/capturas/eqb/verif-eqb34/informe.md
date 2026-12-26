# Verificación de EQB34 en staging · 23/12

Base: `loopB/integracion` (`7ac56b03`) en `:3400`, staging, sin IA real (la corta, «Sugerir nota» y la ayuda con IA fallan porque no hay clave). 390 y 1280.

**Resumen:** 6 puntos OK y 1 parcial (3). Sin P0 ni P1. Nuevo: 1 P2 y 6 P3.
axe serio y crítico: 0 (claro, y oscuro en «Mi progreso» del invitado, materia de Mónica y correcciones). Sin avisos de hidratación. En consola, solo los 500/502 por la falta de IA y el aviso de Motion con movimiento reducido.

## Por punto

| # | Qué | Estado | Evidencia |
|---|---|---|---|
| 1 | «Mi progreso», invitada y alumno con cuenta | **OK** | La corta en espera sale neutra con reloj y «Espera que tu docente la corrija», sin «Correcta:» ni «Explicame el error». La fila dice 2/3. Práctica sin nada calificado: «Quedó sin calificar» en la fila y en el detalle. `1-invitada-detalle-390.png`, `1-alumna-tarea-390.png`, `1-alumna-sin-calificar-390.png`, `1-invitada-sin-calificar-1280.png` |
| 2 | «Mostrame dónde» | **OK** | Laura: las 4 preguntas iluminan la lista de cursos. Mónica: su link «Ver link de la materia (para todos)». `eqb-nueva-5`: «Todavía no tenés cursos abiertos: primero creá uno.» y el botón lleva a «+ Crear curso» (el rótulo del botón dice «grupo», ver P2-1). El aviso tarda unos 6 s en salir. `2-*.png` |
| 3 | Respuesta de la IA para Mónica | **Parcial** | La IA real del entorno da 502 (mensaje de error correcto). Con respuestas simuladas en el navegador, los botones y el menú se traducen bien, pero quedan frases raras (P3-1). `3-simulada-390.png` |
| 4 | «Sugerir nota» con teclado | **OK** | Si anda (simulado en el navegador), el foco queda en «Nota»; si falla (real), vuelve al botón; si mientras tanto se fue a otro campo, no se lo sacan. Mientras sugiere, el foco está en `body`. `4-sugerir-*.png` |
| 5 | Informe de Mónica | **OK** | Temas y hoja incluyen las sueltas (Gramática básica 40 %, coincide con Julieta); «Temas (2)»; la hoja dice «menos de 60 %»; aprobadas ≤ hechas; la nota de la planilla dice dónde verlas; el número lleva a la ficha con Enter; el CSV trae las 2 sueltas al final. Con el plan demorado 7 s no aparece ningún número antes de tiempo. `5-monica-*.png`, `5-monica-informe.pdf` |
| 6 | Informe de Laura | **OK** | La invitada ya no tiene «Pendiente y ordenada» (2/3 = 67 %). Queda «Función lineal (43 %)», que es 3 de 7 en la base. CSV sin columnas de sueltas y sin la nota de sueltas. `6-laura-*.png`, `6-laura-informe.pdf` |
| 7 | Consola, hidratación, axe | **OK** | Ver el resumen. |

## Lo nuevo

### P2-1 · «Ir a: Crear un grupo» para una docente de curso
- **Qué ve** (`eqb-nueva-5`, 390 y 1280, `2-eqb-nueva-5-descargar-390.png`): arriba «Todavía no tenés cursos abiertos» y en el botón «Ir a: Crear un grupo».
- **Por qué la frena:** toda su pantalla dice «curso»; «grupo» parece otra cosa.
- **Dónde:** `lib/como-hago.ts` l. 407, `pasoDeLaAccion` busca la previa con `accionPorId(accion.previa.id)` sin modalidad.
- **Propuesta:** pasarle la modalidad (guardarla en la acción que devuelve `enModalidad`, o sumar el parámetro) para que diga «Ir a: Crear un curso»; en particular, el título que le corresponda. Un test con `modalidad: 'curso'`.
- **Esfuerzo:** chico. **Impacto:** medio.

### P3
1. **Traducción de la IA (particular), frases raras** (`lib/como-hago.ts`, `textoDeParticular`):
   - «Cada grupo trabaja con una materia.» sale «Cada materia trabaja con una materia.» Es la frase del propio aviso de `crear-grupo`, así que la IA puede repetirla. Reemplazo puntual: `'Cada link es de una materia.'`
   - «Tu grupo aparece ordenado…» sale «Tu materia aparece ordenado».
   - «Mandá la tarea a tu grupo con «Mandar a mis alumnos»» queda con «grupo», porque el `con` de `NO_ES_LA_MATERIA` es muy amplio. Acotarlo a `con (?:\d+|tus alumnos|preguntas)`.
2. **Lector de pantalla:** en la corta en espera, el reloj tiene `aria-label` con el mismo texto que la línea de abajo y se lee dos veces. `components/alumno/progreso/detalle-del-intento.tsx`: el `Clock` con `aria-hidden`.
3. **Fila «2/3»:** el detalle tiene 5 preguntas y el resultado decía «2 de 5 correctas · 2 esperan…». Con pendientes, `components/alumno/progreso/intento-del-historial.tsx` podría decir `'2/3 calificadas'` (texto nuevo en `MI_PROGRESO`).
4. **Hoja de la particular:**
   - «Las tareas que mandaste a alumnos sueltos…» le habla a la docente en un papel que puede ir a la familia. Propuesta para `lib/textos.ts`: `'Las tareas enviadas a un solo alumno se cuentan en «Tareas hechas».'`
   - Arriba dice «2 tareas entregadas» y la tabla «Tareas» no las lista (solo «0 de 4» y programadas). Ya venía de antes.
5. **Carga de la particular:** antes de saber el plan se ve «Cursos», «Buscando el seguimiento del grupo…» y «Práctica de invitados», y después cambia a «materia». Los números sí esperan. Solo se nota con red lenta.
6. **Datos del seed (no es la app):** `scripts/seed-staging-eqb.ts` ~l. 469 guarda `{ selectedIndex: 1 }` en `respuestas_reveladas`, pero la app espera `{ type: 'multiple_choice', value: 1 }`. Con `eqb-alumno-11`, `12`, `13` y `15`, la Tarea 2 rompe en la pregunta 1 («Selection type does not match question type»). Corregir el seed para no confundir la próxima verificación. Además, `eqb-alumno-14` no tiene mail y el ingreso de desarrollo no le abre sesión.

## Los 3 de mejor impacto/esfuerzo
1. «Ir a: Crear un curso» (P2-1).
2. Las tres frases de la traducción (P3-1).
3. «2/3 calificadas» y el reloj sin `aria-label` (P3-2 y 3).

## No medido
IA real, mails, celular físico, hoja de la particular impresa en papel de verdad (solo PDF).

## Ids, datos usados y creados en staging
- Usuarios: `eqb-laura-1`, `eqb-monica-2`, `eqb-nueva-5`, invitada `guest_3c05643989b39f5bcb6b5c335622112b`, `eqb-alumno-17` (Bautista), `eqb-alumno-15` (solo para reproducir el dato del seed).
- Grupos 1275 y 1276. Asignación 1500. Intento 6441. Respuesta 33236 («Sugerir nota», no guardó nada).
- **Creado:** intento 6442 (`eqb-alumno-17`, Tarea 2, 2 cortas sin calificar) con sus respuestas reveladas; prácticas 6443 (`eqb-alumno-17`) y 6444 (invitada), por `POST /api/quiz/save-result`, con 2 cortas sin calificar, tema «eqb-v34 sin calificar» y materia «classroom-1275» (puesta por mí en el pedido). Suman 2 ejercicios de práctica a cada uno en el informe de Laura.
- Lecturas directas a la base de staging: solo `SELECT`, comprobando antes `deployment_env = staging`. No se tocó código ni git.
