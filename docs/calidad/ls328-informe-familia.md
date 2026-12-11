# LS328 · El informe a la familia después de quitar al alumno

> **Actualización (LS328b):** se implementó la propuesta A. `quitarAlumno` y el `DELETE` de miembros llaman a `revocarInformesDelQuitado` (`lib/informe-revocar-server.ts`): si al alumno no le queda ninguna membresía activa con esa docente, sus links se revocan en la misma sentencia; si falla, avisa a Sentry y el quitar sigue. Queda para que Mauro revise. Lo que sigue es el análisis previo.

Solo investigación, leyendo el código de `origin/loop4/integracion` (11/12/2026). No se cambió código ni se consultó ninguna base. La pregunta viene de LS290 y LS293, que anotaron que «quitar a un alumno no revoca su informe: el link sigue vivo hasta 30 días».

## Resumen

**Lo que decían LS290 y LS293 no es del todo cierto: en el caso común el link deja de mostrar datos apenas se quita al alumno.** Pero lo hace sin revocarse, así que **vuelve a funcionar si el alumno se reincorpora**, y queda un caso en el que sí sigue vivo.

## Cómo funciona hoy

- El informe **no es una foto**: `/informe/<token>` se arma en el momento (`leerInformePublico`, `lib/informe-familia-server.ts`) con los datos de hoy. La tabla `informes_compartidos` guarda solo el hash del token, la docente, el alumno, los «próximos pasos» que escribió la docente, y las fechas de creación, vencimiento (30 días), revocación y primera vista.
- Para armarlo llama a `leerFichaAlumno(docente, alumno)`, que parte de `leerMiembros`: **solo membresías `active` en grupos `open` de esa docente**. Si no hay ninguna, devuelve `null`, y la página muestra el mismo «este link no existe» que un link inventado, vencido o revocado (`app/(entrada)/informe/[token]/page.tsx`).
- Lo que muestra, cuando hay ficha: el nombre en el grupo, las materias, los temas flojos y dominados, los intentos del último mes, el examen y los próximos pasos. Sin email, sin otros alumnos.

## Qué pasa en cada caso

| Caso | ¿Qué ve quien abre el link? | ¿Datos nuevos posteriores a la baja? | ¿Revocado? |
|---|---|---|---|
| **La docente quita al alumno de todos sus grupos** (`quitarAlumno`, «Quitar» en la planilla): las membresías pasan a `removed` | «Este link no existe». Es lo mismo que un link inválido. | No: no hay ficha, no se lee nada. | **No.** La fila sigue sin `revocado_el`. |
| **La docente lo vuelve a sumar** («Volver a sumar») o el alumno reentra con el código del grupo (la membresía vuelve a `active`) | **El link viejo vuelve a funcionar** (si no venció), con los datos de hoy y los mismos «próximos pasos». | Sí, los de hoy. | No: nunca estuvo revocado. |
| **La docente quita al alumno de un grupo, pero sigue activo en otro de la misma docente** (`DELETE /api/teacher/classrooms/[id]/members/[memberId]`, que quita de uno solo) | **Sigue vivo.** Muestra las materias de los grupos que le quedan. Los temas y los intentos salen de «grupos abiertos de esa docente» sin mirar si la membresía está activa, así que **incluyen lo que hizo en el grupo del que lo quitaron** (los datos viejos, no los nuevos de ese grupo, que ya no puede rendir salvo que reentre). | Sí, pero solo de los grupos donde sigue activo. | No. |
| **Se cierra el grupo** (`status = 'closed'`) y era el único de ese alumno con la docente | «Este link no existe»: todas las lecturas piden `c.status = 'open'`. Si se vuelve a abrir, el link revive. | No. | No. |
| **El grupo se cierra pero el alumno tiene otro abierto con la misma docente** | Sigue vivo con los datos del grupo abierto. | Solo los del grupo abierto. | No. |
| **El alumno borra su cuenta** (o alguien hace el `DELETE FROM users` a mano, que es el procedimiento de hoy según LS290) | «Este link no existe»: `informes_compartidos.alumno_id` es `ON DELETE CASCADE`, la fila desaparece. | No. | Se borra la fila entera. |
| **La docente borra su cuenta** | Igual: `teacher_id` también es `ON DELETE CASCADE`. | No. | Se borra la fila. |

## ¿La docente puede revocar a mano?

- **Sí, mientras el alumno esté en su ficha.** El botón está en la ficha (`components/docente/compartir-informe.tsx`, montado en `ficha-alumno.tsx`); lista los links vigentes del alumno (`GET /api/teacher/alumnos/[userId]/informes`) y revoca con `DELETE /api/teacher/informes/[id]` (`revocarLinkDeInforme`: `UPDATE … SET revocado_el = NOW() … WHERE id AND teacher_id`). Solo la dueña del link puede revocarlo; una revocación posterior da 404.
- **Una vez que el alumno está quitado, la docente ya no tiene dónde verlo:** la ficha de un alumno sin membresía activa no se abre, así que **no puede listar ni revocar sus links desde la pantalla**. La ruta `DELETE` funciona si se conoce el `id`, pero el id solo se ve en esa lista. Para el caso «quité al alumno y me arrepentí de haber dado el link» no hay camino en la interfaz; lo tapa, por ahora, que el link no muestra nada mientras dure la baja.

## Qué es un problema y qué no

1. **El caso común está bien en lo que importa:** un alumno quitado no sigue exponiendo datos nuevos.
2. **Mala sorpresa 1: el link «resucita»** si se vuelve a sumar al alumno (o reentra con el código, que es por diseño). La familia que recibió un link y vio «no existe» lo vuelve a ver funcionando, con la posibilidad de que la docente no lo recuerde. No es una fuga hacia terceros, pero la docente cree que «quitar» cortó el link, y no lo cortó.
3. **Mala sorpresa 2: quitar de un grupo y no de todos** deja el informe vivo y con la historia del grupo del que salió.
4. **Mala sorpresa 3: sin revocar, la docente no tiene cómo cortar un link de un alumno quitado.**
5. El token vale 30 días como una contraseña (256 bits al azar, guardado como hash) y todo corta apenas se revoca; **eso sí está bien**.

## Propuestas

**A (recomendada). Revocar automáticamente al quitar, cuando ya no le queda ninguna membresía activa con esa docente.**
- En `quitarAlumno` (la que quita de todos los grupos) y en el `DELETE …/members/[memberId]` (después de quitar, si no le queda ninguna activa con esa docente): `UPDATE informes_compartidos SET revocado_el = NOW() WHERE teacher_id = … AND alumno_id = … AND revocado_el IS NULL`.
- Cambio chico (una sentencia, con la válvula de la 047: si la tabla no existe, se saltea). Sin migración.
- Efecto: el link muere para siempre al quitar; «Volver a sumar» no lo resucita; la docente genera uno nuevo si quiere. La pantalla del link no cambia: ya dice «no existe» (se mantiene igual que vencido o revocado, a propósito, para no confirmar que un token existió).
- Test: rojo con un alumno con link, se lo quita, se lo vuelve a sumar y el link sigue sin abrir.

**B (opcional, sobre A). Que el informe de un alumno quitado de un grupo, pero activo en otro, no cuente lo del grupo del que salió.** Habría que filtrar `leerTemas` y los intentos por membresías activas, en la ficha de la docente también, y eso cambia lo que ve la docente en toda la ficha, no solo el informe. No lo recomiendo hoy: es un ajuste más grande para un caso raro (un alumno con dos grupos de la misma docente y quitado de uno).

**C (alternativa). Un mensaje distinto, «este informe ya no está disponible».** Sirve a la familia, pero distinguirlo de «no existe» confirma que el token existió. Con un token de 256 bits no es un riesgo real; es una decisión de texto (`INFORME_FAMILIA.pagina.noExiste` y `noExisteDetalle`). Si se quiere, va con A.

**D (opcional). Poder revocar desde la lista de «Quitados».** Hoy la docente que quitó a alguien no ve sus links. Si no se hace A, esta es la forma mínima de darle control (un botón «Revocar links» junto a «Volver a sumar»). Con A deja de hacer falta.

**Lo que no recomiendo cambiar:** el cierre del grupo. Que el link no muestre nada mientras el grupo está cerrado y vuelva si se reabre es coherente con que cerrar es reversible.

## Para decidir (Mauro)

1. **¿Se hace A?** Recomendación: sí; es la que corta el único «sigue vivo» que quedaba y alinea lo que la docente cree con lo que pasa al quitar.
2. **¿Se hace C junto con A?** Recomendación: no hace falta; dejar «no existe» para todos los casos.
3. Corregir en `ls290-privacidad.md` y `ls293-links-compartidos.md` (y en `ls300-resumen-seguridad.md`) la frase «quitar a un alumno no revoca su informe: el link sigue vivo hasta que vence»: en el caso común el link deja de mostrar datos, solo que no queda revocado.
