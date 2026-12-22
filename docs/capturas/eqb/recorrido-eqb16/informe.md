# Recorrido EQB16 · 22/12 · Mónica a 390, Laura a 1280

Staging en :3400. Entrada por id (`eqb-monica-2`, `eqb-laura-1`). Generación simulada y el resto de las rutas de IA cortadas en el navegador. Capturas en `monica/` y `laura/`. Nada se commiteó.

**Resultado: hay un P0.** «Mandar tarea» desde la página del grupo o de la materia no hace nada.

## 1. Verificación

| # | Qué | Resultado | Captura |
|---|---|---|---|
| 1a | EQB14.1: «…» a 390 se toca | Sí. Las 24 filas responden en su posición normal y el menú abre con toque | `laura/02-menu-fila-390.png` |
| 1b | EQB14.1: filas de quien falta a 1280 en una línea | Sí. Miden 61 px | `laura/02-filas-faltan-1280.png` |
| 1c | EQB14.1: programada sin «Recordarle» | Sí. Dice «Abre el 25/12. Desde ese día…» | `laura/01-quienhizo-1481-1280.png` |
| 2a | EQB15.1: lo aprobado sobrevive a recargar | Sí | `laura/06-tras-recargar.png` |
| 2b | EQB15.1: lo editado sigue contando | Solo después de «Guardar». Sin guardar, la recarga lo pierde (con el aviso del navegador) y antes de guardar no suma (ver N2) | `laura/07-tras-guardar.png` |
| 2c | EQB15.1: guardar y recargar | Sí. «3 de 4 revisadas · 1 editada» | `laura/08-guardar-y-recargar.png` |
| 2d | EQB15.1: en Armar, la pregunta agregada no queda aprobada | Sí. «1 de 6 revisadas» | `monica/04-agregada-no-aprobada.png` |
| 3a | Reenviar desde Mis tareas: precarga y conserva | Sí. Hasta 30/12 20:00 e intentos 2, igual en la API | `laura/13-reabrir-mis-tareas.png`, `monica/09-reabrir-mis-tareas.png` |
| 3b | Reenviar desde la página del grupo («Mandar tarea») | **No. El diálogo nunca aparece** (N1) | `laura/13-grupo-tras-elegir.png`, `monica/11-pagina-tras-elegir-no-pasa-nada.png` |
| 3c | Reenviar desde Armar | Sí (Mónica) | `monica/08-reabrir-armar.png` |
| 3d | Cerrada pide nuevo «Hasta» | Sí. Botón deshabilitado y «Ya cerró: elegí un nuevo «Hasta»…» | `laura/14-reabrir-cerrada.png` |
| 3e | Mónica sin «grupo» en el diálogo de mandar | Sí en ese diálogo. No en otros textos (N3) | `monica/06-enviada.png` |
| 4a | Ficha: mandar lo ya mandado a algunos suma sin duplicar | Sí con asignaciones nuevas (una asignación, 2 destinatarios). No con la sembrada `solo_user_id`: 409 (N4) | `monica/19-sumar-julieta.png`, `monica/20-cuento-a-julieta.png` |
| 4b | La de todo el grupo marca «Ya la tiene» | Sí | `monica/17-ficha-mandar.png` |
| 4c | «Mis alumnos»: nivel escrito | Sí. «Flojo: El cuento», «Dominado: Gramática básica» | `monica/21-alumnos.png` |
| 5 | EQB16.3: pedidos a `/api/teacher/plan` | Sí. 0 en `/teacher` y en `?seccion=tareas`, las dos docentes, 390 y 1280, contexto nuevo cada vez. El distintivo del avatar se ve | `monica/20-hoy-390.png` |
| 6 | axe sin serios ni críticos; consola | Sí, claro y oscuro. Solo `landmark-unique` (moderado) en «Quién hizo». Sin errores de hidratación; el único error de consola es el 409 de N4 | |

La ficha de Laura no ofrece «Mandarle una tarea que ya tengo» (plan Aula), así que el punto 4 se probó solo con Mónica.

## 2. Hallazgos

### P0

**N1 · «Mandar tarea» desde la página del grupo no hace nada** (Mónica 390, Laura 1280).
- Ve: toca «Mandar tarea», elige una tarea, el diálogo se cierra y queda la página. No hay pedido, error ni aviso.
- La frena: es el botón principal para mandar desde el curso. Cree que la mandó o abandona.
- Causa: `components/docente/grupo/pagina-del-grupo.tsx:474` monta `{mandando && <MandarTareaAlGrupo …>}`. Al elegir, `mandar-tarea-al-grupo.tsx` llama `onCambiar(false)`, el padre desmonta todo, incluido el `ShareQuizDialog`. Entró en `d13557da` (30/11, AL2-AL3) y la línea también está en `main`.
- Cambio: dejar el componente montado después del primer uso (`const [mandoUnaVez, setMandoUnaVez] = useState(false)`; `{(mandando || mandoUnaVez) && …}`), manteniendo la carga perezosa. Los tests no lo ven porque `pagina-del-grupo.test.tsx:22` simula el componente: hace falta uno sin el mock, o un e2e que termine en el diálogo «Mandar la tarea».
- Esfuerzo S. Impacto muy alto. EQB16.2 (precarga desde el grupo) queda sin poder verificarse hasta arreglarlo.

### P2

**N2 · Una pregunta editada no cuenta hasta guardar** (Laura 1280, `laura/05-aprobadas-y-editada.png`).
- Ve: «2 de 4 revisadas · 1 editada» y la editada sigue con «Aprobar». Después de guardar pasa a 3 de 4.
- La frena: la decisión 19 dice que editada cuenta como revisada; parece que falta aprobarla.
- Cambio: en `components/teacher-quiz-review.tsx`, sumar a las aprobadas al tocar «Listo», no al guardar (línea ~438). Si se sale sin guardar, el hash del contenido ya la descarta. S.

**N3 · Mónica todavía lee «grupo»** (390).
- Ve: «Mandar una tarea al grupo» (`lib/textos.ts:2386`), «…el resto del grupo no la ve…» (`:6899`), «Ya la tiene: está mandada a todo el grupo» (`:6903`), «nota de tareas del grupo» (`:2041`), «Esta tarea ya está asignada en el grupo…» (`:6882`).
- Cambio, para particular: `Mandar una tarea a la materia`; `La recibe solo este alumno. Tus otros alumnos no la ven si no se la mandaste.`; `Ya la tiene: la mandaste a todos tus alumnos`; `nota de tareas de la materia`. Esos componentes tienen que recibir la modalidad. S/M.

**N4 · Tarea individual vieja: 409 sin salida** (Mónica, ficha de Julieta, «El cuento»; ya anotado en EQB15 «para más adelante»).
- Ve: la opción se deja elegir y recién después dice «retirala primero», lo que se la sacaría a Bruno.
- Cambio: que la ruta convierta `solo_user_id` en lista de destinatarios al sumar (`lib/destinatarios-server.ts`). Sin eso, deshabilitar la opción con `Ya la mandaste a otro alumno`. M.

### P3

- **`components/share-quiz-dialog.tsx`:** con un «Hasta» de las 15:27 o 20:00, la ayuda sigue diciendo «Queda hasta las 23:59.» (`textos.ts:1279`). Mostrarla solo si el valor termina en 23:59.
- **Mis tareas:** una tarea cerrada dice «Mandada a EQB 2.º A». Texto propuesto: `Cerrada en ${grupo}`.
- **«Quién hizo» de una programada** (`planilla-de-tarea.tsx`): quedan «En vivo», 5 filtros y 24 filas «Sin empezar» bajo el aviso. Ocultar En vivo y filtros.
- **«Revisá y aprobá» desde Mis tareas** (`teacher-quiz-review.tsx`): el título es un `p`, no un encabezado, y «Editar pregunta» / «Rehacer pregunta» no dicen el número como «Aprobar» y «Quitar».
- **Ficha con plan Aula:** «Mandarle una tarea» no aparece y no se explica. Texto: `Mandar a un solo alumno viene con el plan Particular.`
- **«Quién hizo»:** `landmark-unique` (moderado) en `#planilla-de-la-tarea-abierta`.
- **Diálogo de mandar a 1280:** el título se va al bajar y «Exportar a Moodle» queda cortado bajo el botón fijo (`laura/14-reabrir-cerrada.png`; el título ya estaba anotado).

## 3. Los 3 cambios de mejor impacto/esfuerzo

1. N1: dejar montado `MandarTareaAlGrupo` (S, P0).
2. N2: la editada cuenta al tocar «Listo» (S).
3. N3: textos de la particular en la ficha y en el selector de la materia (S/M).

## 4. Datos que dejé en staging

- Tareas creadas: 1875 (borrador de Armar, Mónica), 1876 `eqb-recorrido16 · mandar` (Laura; asignación 1484, **cerrada**), 1877 `eqb-recorrido16 · armar` (asignación 1488, a toda la materia), 1878 `eqb-recorrido16 · sumar` (asignación 1490, Bruno y Julieta).
- **Sembrada modificada:** la pregunta 3 de la 1871 quedó con «(eqb editada)» guardado; las preguntas 1, 2 y 3 figuran aprobadas solo en el navegador de la prueba. Sigue sin mandar.
- No borré nada.
