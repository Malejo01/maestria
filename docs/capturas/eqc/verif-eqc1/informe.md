# Verificación en pantalla de EQC1.1, 1.2, 1.3, 1.5, 1.6 y 1.8 (26/12, staging :3400, IA simulada)

## Resultado por punto
| Punto | Estado | Casos |
|---|---|---|
| 1. Bienvenida | Anda | Recargar en 2 de 3 se queda ahí (`?paso=alumno-2`). `ZZZ999`: mensaje bajo el campo, foco en el campo, código intacto, el rol sigue vacío. Código real: va a `/aula/<código>`, y «Atrás» no vuelve a la bienvenida (cae en la página anterior). «Tengo profe, pero todavía no el código» lleva a 3 de 3 y termina en Mis tareas. «Volver» hasta el selector y recargar: se queda en el selector. Cuenta con rol en `/?paso=alumno-3`: va a `/aulas`. |
| 2. Mis tareas | Anda | Responder 1 y salir: «1 de 3 respondidas» y «Seguir la tarea» sin recargar. Al terminar: intentos y mejor nota al día. Programada: sin intentos ni botón. Sin intentos: sin botón apagado, con «Practicar los mismos temas» (aparece un instante después). Vencida y grupo cerrado: sin botón y sin prometer intentos. Invitado: «Entraste como {nombre}…»; con cuenta no sale. Sin grupos: «Sumarme a un grupo con un código». |
| 3. Cuestionario y resultados | Anda | Sin botón flotante en el cuestionario: las 4 opciones libres a 390. El reporte del encabezado abre, Escape cierra solo el reporte y el foco vuelve al botón (cuestionario 390, resultados 1280). Nota alta (10), media (6,7) y baja (0): sin insignia repetida. |
| 4. Mi progreso con cuenta | Anda | Fallé la 1, dejé la 2 sin calificar, acerté la 3: «Errores que se repiten (1)», materia «eqc-b- Matemática», solo el tema fallado; sigue igual al recargar. En la base hay una sola fila (403). |
| 5. Me preparo solo | Anda | Práctica terminada: 1 POST `…/resultados`. «Volver a intentar» con la generación fallando (los resultados se vuelven a montar), atrás y adelante: sigue habiendo 1. Dos prácticas, dos filas (5171, 5172). «Volver a mi plan» cierra los resultados, así que desde ahí no se vuelven a montar. |

## «Preparando tu cuenta…»
No molesta: 250 a 370 ms en 4 cargas (dev). Con `/api/auth/session` demorada 6 s, la pantalla aparece a los 3,9 s (33-preparando-sesion-lenta-1280).

## Lo que encontré de paso
- **P2 · «falta 1 que corrige tu docente», y ya está corregida** (25-cuenta-resultados-con-sin-calificar-390, 26-progreso-cuenta-390). Opción múltiple sin red al verificar y seguir sin reintentar: resultados dice «Nota por ahora 5,0 · 1 de 2 · falta 1 que corrige tu docente»; el servidor la corrigió al guardar (intento 6524: 6,67, 2 correctas, 0 sin calificar) y Mi progreso muestra «6,7 de 10 · 2/3». Causa: `app/api/quiz/save-result/route.ts:217-249` recalcula todo y `components/results-screen.tsx` arma la nota parcial con las respuestas del navegador. Además, el panel dice «No cuenta como error en tu nota»; por el mismo camino, una respuesta mal elegida contaría (inferido del código, probé solo con una correcta). Propuesta: que los resultados usen las cifras que devuelve el guardado. No es de esta tanda.
- **P3 · Nombre sin espacios se sale de «Entraste como…»** (23-nombre-largo-mis-tareas-390), con 80 caracteres seguidos; un nombre real con espacios parte bien. `components/alumno/mis-aulas.tsx`: agregar `break-words`.
- **P3 · La bajada de los resultados quedó descentrada a 390** respecto del título (15 y 19).
- **P3 · Grupo cerrado dice «Aula cerrada»** en un curso (22-grupo-cerrado-390): vocabulario viejo de `ASSIGNMENT_STATE_LABEL`.
- **P3 · Atrás del navegador sobre los resultados** deja el cuestionario abierto encima de «Mis materias».
- El diálogo de salir todavía dice «Se pierde lo que respondiste»: es EQC1.4, que no estaba en la lista integrada.

## No probado
Bienvenida viniendo de `/preparar` y del docente; corte de red o 5xx al buscar el código; EQC1.8 (tipos de pregunta: lo mira qa); «A reforzar» con ids viejos `classroom-N`; lector de pantalla.

## Datos nuevos en staging
- Cuentas: `eqc-b-alu-nueva`, `eqc-b-alu-nueva2`, `eqc-b-alu-nueva3` (nueva3 quedó sin rol).
- Invitado: `guest_ccc51b75c0d8c721adc6cb7166e2339e`.
- Intentos 6517, 6520, 6522, 6524, 6526, 6533 · error 403 · materia 4470 · `autodidacta_resultados` 5171, 5172.
- El grupo 1296 lo cerré para la prueba y lo reabrí (estado `open`). Al invitado `guest_e3138b…` le cambié otra vez el nombre por SQL.
- Borré dos capturas mías: una mostraba la lista de usuarios del ingreso de desarrollo (con un nombre real) y otra estaba en blanco.
