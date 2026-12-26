# Verificación de EQB35 en staging · 23/12

Base: `loopB/integracion` (`7c13e376`) en `:3400`, staging, IA simulada. 390 y 1280.

**Resumen:** los 7 puntos OK (el 6 con una salvedad de datos). Sin P0, P1 ni P2. Quedan 4 P3.
axe serio y crítico: 0 (claro, y oscuro con movimiento reducido en «Mi progreso» de la invitada, materia de Mónica y lista de `eqb-nueva-5`). Sin avisos de hidratación ni errores de consola; solo el aviso de Motion con movimiento reducido.

## Por punto

| # | Qué | Estado | Evidencia |
|---|---|---|---|
| 1 | `eqb-nueva-5`, «Cómo hago» → «Mostrame dónde» | **OK** | Las 4 preguntas muestran «Todavía no tenés cursos abiertos» con «Ir a: Crear un curso». El aviso sale en 1,8 a 2,5 s, incluida la navegación (antes unos 6 s). Con Enter en el botón ilumina «+ Crear curso». `1-*.png` |
| 2 | Mónica, respuesta de la IA (simulada en el navegador) | **OK** | «Grupos» → «Alumnos», «Crear grupo» → «Ver link de la materia (para todos)», «Mandar a mi curso» → «Mandar a mis alumnos». El resto queda igual: no salen «Cada materia trabaja con una materia» ni «Tu materia aparece ordenado». `2-*.png` |
| 3 | «Mi progreso» | **OK** | En el árbol de accesibilidad «Espera que tu docente la corrija» aparece una vez por corta y el reloj no se anuncia. La fila de la tarea dice «2/3 calificadas» (invitada 6441 y `eqb-alumno-17` 6442), sin desborde a 390. La práctica sin calificar sigue en «Quedó sin calificar». `3-*.png` |
| 4 | Hoja impresa de Mónica | **OK** | Dice «Las tareas enviadas a un solo alumno se cuentan en «Tareas hechas».» Sin «mandaste» ni segunda persona. La pantalla de la materia conserva el texto para la docente. La hoja de Laura no trae la nota. `4-*.png`, `4-monica-informe.pdf` |
| 5 | Particular con red lenta (plan demorado 7 s) | **OK** | En la página de la materia se ve «Volver al listado», «Buscando el seguimiento…», sin «Cursos», «grupo» ni «invitados». Al llegar el plan queda como antes. `?seccion=alumnos&vista=grupos` no pide el plan desde el navegador (llega del servidor): con todas las lecturas demoradas 6 s muestra «Tu link para alumnos» y «Buscando tu link…». `5-*.png` |
| 6 | Tarea 2 | **OK** (11, 13 y 15) | Abre, «Verificar» responde «Ya habías respondido esta pregunta: vale tu primera respuesta» y «Siguiente» pasa a la 2/5. `eqb-alumno-12` y `14` no tienen mail y el ingreso de desarrollo no les abre sesión: en la base sus filas ya tienen `{ type, value }` (76 de 76 filas `eqb` con `type`). «Mi progreso» no lista la tarea sin empezar; se llega por «Mis tareas» en la barra. `6-*.png` |
| 7 | Consola, hidratación, axe | **OK** | Ver el resumen. |

## Lo nuevo (todo P3; no lo introduce EQB35)

1. **La particular oye «grupo» en «Copiar link».** `eqb-monica-2`, lista de Alumnos, 390 y 1280: el nombre accesible es «Copiar link del grupo EQB Lengua 1.º año».
   - Archivo: `components/docente/tarjeta-de-grupo.tsx` l. 93.
   - Propuesta: `particular ? MIS_GRUPOS.particular.copiarLink(grupo.name) : …`, como ya hace `pagina-del-grupo.tsx` l. 253. Esfuerzo chico, impacto medio-bajo.
2. **Sin materia, el paso de «crear curso» pide elegir una.** `eqb-nueva-5`: el globo dice «Tocá este botón, elegí la materia y ponele un nombre…» y el botón abre «Primero creá la materia de este curso.» `1-ir-a-crear-1280.png`, `1-crear-curso-sin-materia-390.png`.
   - Archivo: `lib/como-hago.ts` l. 97.
   - Propuesta: `'Tocá este botón y seguí los pasos: elegís la materia (si no tenés, la creás ahí) y le ponés un nombre. Te damos el link para pasarles.'` Esfuerzo chico, impacto bajo-medio.
3. **«Hay 1 invitado…» antes del nombre.** Particular con red lenta, lista de Alumnos: primero «Hay 1 invitado que todavía no entró.» y después «Dante todavía no entró.» Pasa ya con el plan leído, mientras llega `/api/teacher/alumnos`.
   - Archivo: `components/docente/tarjeta-de-grupo.tsx` (~l. 70 a 90).
   - Propuesta: mientras se busca el nombre, mostrar solo «Entraron 3 alumnos.»; la frase con la cantidad queda para cuando la lectura falla. Esfuerzo chico, impacto bajo.
4. **Sigue abierto de EQB34 (P3-4, segunda mitad):** la hoja de Mónica dice «2 tareas entregadas» y la tabla «Tareas» muestra «0 de 4» y programadas. Las sueltas entregadas no figuran. Propuesta: aclarar en el encabezado o listar las sueltas como «a un alumno». Decidir antes de tocar.

**Nota sobre la decisión 24:** como se esperaba, la particular puede leer «primero creá un grupo» si la IA lo escribe así. No lo cuento como hallazgo.

## Los 3 de mejor impacto/esfuerzo
1. «Copiar link de la materia» (P3-1).
2. Texto del paso de «crear curso» (P3-2).
3. Frase del invitado sin salto (P3-3).

## No medido
IA real, mails, celular físico, hoja impresa en papel (solo PDF).

## Ids y datos usados
- Usuarios: `eqb-nueva-5`, `eqb-monica-2`, `eqb-laura-1`, `eqb-alumno-11`, `13`, `15`, `17`, invitada `guest_3c05643989b39f5bcb6b5c335622112b`; `eqb-alumno-12` y `14` (sin sesión).
- Grupos 1275 y 1276. Asignaciones 1499 y 1500. Intentos 6441 a 6444.
- **Creado:** nada a propósito. En la Tarea 2 se tocó «Verificar» sobre respuestas ya reveladas: no se guardaron intentos.
- Base de staging: solo `SELECT`, comprobando antes `deployment_env = staging`. No se tocó código ni git.
