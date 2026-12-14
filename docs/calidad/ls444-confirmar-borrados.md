# LS444 · Confirmar lo que no tiene vuelta atrás

Barrido de cada acción irreversible: borrar, archivar, cerrar grupo, quitar alumno, revocar link, descartar borrador y cancelar tarea. Cada una tiene que (1) pedir confirmación con el nombre de lo que se pierde, (2) dejar el foco inicial en «Cancelar» (Escape cancela), (3) usar el botón destructivo del sistema de diseño, sin rojo literal, y (4) avisar al terminar y dejar el foco en un lugar con sentido.

## Lo nuevo

- `components/sistema/confirmar-accion.tsx` (`ConfirmarAccion`): un `AlertDialog` de Radix (foco inicial en «Cancelar», Escape cancela, no se cierra ni se aprieta dos veces mientras trabaja), con título con el nombre, detalle, error en línea y botón destructivo.
- `Boton variante="destructivo"` (`components/sistema/boton.tsx`): borde y texto con el color de «flojo» (un token), sin rojo ni hexadecimales. Reemplaza el `className="border-flojo text-flojo hover:…"` que se armaba a mano y las dos `Button variant="destructive"` de shadcn.
- `instalarRescateDeFoco` (`lib/foco-al-navegar.ts`), montado en `FocoAlNavegar`: si el elemento que tenía el foco se quita de la página (la fila del alumno, la tarjeta de la tarea) y el foco queda en `<body>`, pasa al `<h1>` de la pantalla. No toca nada si el foco está en un elemento que existe, ni si Radix ya lo devolvió a otro.

## Tabla del barrido

| Acción | Dónde | Antes | Ahora |
|---|---|---|---|
| Borrar tarea / borrador | `mis-tareas.tsx` | confirmación en línea, sin nombre, foco en el botón | `ConfirmarAccion`: «¿Borrar la tarea "…"?», foco en «No borrar»; aviso «Listo, borraste la tarea …» (toast) |
| Borrar materia | `mis-materias.tsx` | `AlertDialog` genérico («Esta seguro que desea eliminar esta materia?», sin tildes) | `ConfirmarAccion` con el nombre de la materia; aviso «Listo, borraste la materia …» (toast) |
| Borrar grupo | `mis-grupos.tsx` | `Dialog` con nombre pero foco no garantizado | `ConfirmarAccion` con nombre; aviso hablado «Listo, borraste el grupo …» |
| Sacar del banco | `banco-de-preguntas.tsx` | dos botones en línea, sin nombre | `ConfirmarAccion` con el texto de la pregunta; aviso que ya existía («Pregunta sacada del banco.») |
| Borrar materia de ejemplo | `materia-de-ejemplo.tsx` | confirmación en línea, sin nombre | `ConfirmarAccion` con el nombre; error en línea |
| Quitar un gasto cargado | `gasto-anuncios.tsx` (admin) | botones en línea | `ConfirmarAccion` con canal y semana; el aviso de estado ya existía |
| Quitar alumno del grupo | `planilla-del-grupo.tsx` | `Dialog` con nombre y foco en «No quitar» | botón destructivo; aviso nuevo «Listo, quitaste a … del grupo.» |
| Quitar alumno de mis grupos | `quitar-alumnos.tsx` | `Dialog` con nombre, el foco no estaba en «Cancelar» | `autoFocus` en «Cancelar» y botón destructivo |
| Quitar invitación de alumno | `mis-alumnos.tsx` | `Dialog` con nombre y foco en «No quitar» | botón destructivo; aviso nuevo «Listo, quitaste a ….» |
| Dejar de compartir un informe (revocar link) | `compartir-informe.tsx` | confirmación en línea sin nombre | título con el nombre de la familia/alumno, botón destructivo y aviso «Listo, dejaste de compartir el informe de …» |
| Revocar invitación de institución | `gestion-de-la-institucion.tsx` | **sin confirmación** (un clic y se iba) | `ConfirmarAccion` con la fecha de creación; aviso «Listo, revocaste la invitación.» |
| Quitar docente de la institución | `gestion-de-la-institucion.tsx` | `AlertDialog` con foco en «Cancelar» | botón destructivo (sin la clase a mano) |
| Quitar tarea del grupo | `tareas-del-grupo.tsx` | `Dialog` con nombre y `autoFocus` | botón destructivo |
| Quitar pregunta / salir sin guardar | `teacher-quiz-review.tsx` | `Button variant="destructive"` de shadcn | `Boton variante="destructivo"`; «Salir sin guardar» ahora empieza con el foco en «Seguir editando» |
| Descartar borrador de práctica («Empezar de nuevo») | `quiz-borrador.tsx` | `Dialog` sin foco en «No» | `autoFocus` en «No» y botón destructivo |
| Archivar programa | `editor-de-programa.tsx` | `AlertDialog` genérico («¿Archivar este programa?») | título con el nombre del programa y botón destructivo |
| Quitar pregunta del borrador | `revisar-cuestionario.tsx` | botón con borde «flojo» a mano | tiene «Deshacer» en el lugar: **no se confirma**; usa la variante del sistema |
| Cerrar grupo / cerrar tarea | `confirmar-cerrar-grupo.tsx`, `tareas-del-grupo.tsx` | confirmación con nombre y, en la tarea, «Deshacer» | sin cambios: se reabren, no se pierde nada (ver abajo) |

## Dónde queda el foco al terminar

- Con `ConfirmarAccion` y los `Dialog` de Radix: al cerrar, Radix devuelve el foco al botón que abrió el diálogo.
- Si ese botón ya no existe (se borró la fila o la tarjeta), antes el foco caía en `<body>`. Ahora lo recoge `instalarRescateDeFoco` y lo lleva al `<h1>` de la pantalla (la lista con el siguiente ítem la sigue teniendo a un Tab). `mis-materias.tsx` conserva su `alCerrarFoco` (`devolverElFoco`).
- Aviso hablado: toasts para borrar materia y tarea (`use-panel-docente.ts`), `Anuncio` para el resto.

## Textos nuevos para aprobar (en `lib/textos.ts`)

- `MIS_TAREAS.borrarDialogo`: `¿Borrar la tarea "{nombre}"?` · «Se borra con sus preguntas. Si ya la mandaste a un grupo, ahí sigue. No se puede deshacer.»
- `MIS_MATERIAS.borrarDialogo`: `¿Borrar la materia {materia}?` · «Se borra con su temario. No se puede deshacer.» · «Sí, borrarla» · «No borrar» (reemplaza el texto genérico y sin tildes).
- `ERRORES.borrada`: «Listo, borraste la materia {nombre}.» · «Listo, borraste la tarea {nombre}.»
- `BANCO_GUARDADAS.confirmarDialogo`: `¿Sacar del banco "{texto}"?` · «La pregunta deja de estar en tu banco. Las tareas que ya la usan no cambian. No se puede deshacer.»
- `MATERIA_DE_EJEMPLO.borrarDialogo`: `¿Borrar la materia de ejemplo "{materia}"?`
- Gasto de anuncios `cargados.confirmarDialogo`: `¿Quitar el gasto de {canal}, semana del {semana}?` · «Deja de contar en el costo por alta. Si te equivocaste, lo cargás de nuevo.»
- `CONFIRMAR.revocarInforme.titulo`: `¿Dejar de compartir el informe de {nombre}?` · `.listo`: «Listo, dejaste de compartir el informe de {nombre}.»
- `CONFIRMAR.quitarAlumno.listo`: «Listo, quitaste a {nombre} del grupo.»
- `CONFIRMAR.quitarInvitacion.listo`: «Listo, quitaste a {nombre}.»
- Grupos `borrarDialogo.listo`: «Listo, borraste el grupo {grupo}.»
- Institución `pendientes.revocarDialogo`: `¿Revocar la invitación creada el {fecha}?` · «El link deja de funcionar: si alguien todavía lo quiere usar, vas a tener que invitarlo de nuevo.» · «Sí, revocarla» · «No revocar» · «Listo, revocaste la invitación.»
- `PROGRAMAS_ADMIN.estado.archivarTitulo` pasa a función: `¿Archivar el programa "{nombre}"?`

## Guardia

`tests/confirmar-borrados.test.ts` (9 pruebas, con el compilador de TypeScript sobre el JSX real y autotest):

1. Todo `variante="destructivo"` (o `Button variant="destructive"`) está en un archivo que confirma: `ConfirmarAccion`, `AlertDialog`, o un `Dialog` con `autoFocus` en «Cancelar». Única excepción, con motivo y sin sobrantes: `revisar-cuestionario.tsx` (tiene «Deshacer»).
2. Todo componente con `method: 'DELETE'` confirma, o está en la lista con motivo (`use-panel-docente.ts`, cuya confirmación vive en `mis-materias.tsx` y `mis-tareas.tsx`; el test lo exige).
3. El título de cada `ConfirmarAccion` es una llamada con argumento o una plantilla: nunca un texto fijo.
4. Nadie arma el botón destructivo a mano con `border-flojo … hover:border-flojo` sobre un `Boton` (excepción: «Corregir tipos» en `mis-tareas.tsx`, que avisa y no borra).
5. La variante destructiva sale de tokens (`text-flojo`, `border-flojo`), sin hex ni rojo.
6. Los diálogos que no son `ConfirmarAccion` mantienen `autoFocus` / `onOpenAutoFocus`.

Más: `components/sistema/confirmar-accion.test.tsx` (7: nombra lo que se borra, foco en «Cancelar», Escape cancela sin confirmar, ocupado bloquea todo, error en línea, botón destructivo) y 5 pruebas nuevas en `lib/foco-al-navegar.test.ts` (rescate del foco).

## Decisiones y lo que quedó afuera

- Cerrar grupo y cerrar tarea no usan la variante destructiva: son reversibles (se reabren; la tarea además tiene «Deshacer»). Siguen pidiendo confirmación con nombre y foco en «Cancelar».
- Archivar un programa se confirma con nombre y botón destructivo aunque se pueda volver a publicar con el mismo link, porque el link deja de funcionar al momento.
- No se probó con lector de pantalla ni en el navegador: el foco se verificó con jsdom. El rescate de foco espera 120 ms después de que cambia el DOM antes de mirar; si Radix devuelve el foco a otro elemento en ese lapso, no lo pisa.
- «Descartar borrador» de la práctica se llama «Empezar de nuevo» en la interfaz.
