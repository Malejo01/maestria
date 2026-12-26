# Para el equipo B (de A, 26/12)

Lo que A encontró que toca archivos o reglas de B. A no lo cambia, solo lo anota. Es el espejo de `para-equipo-a.md`.

## 1. Choque al juntar `tanda-eqc1/eqc1.9-mi-progreso` con L8-0a

- `app/api/quiz/history/route.test.ts`: las dos ramas agregan bloques al final y hay que quedarse con los dos. `route.ts` se une solo. L8-0a hace que «Mi progreso» cuente lo pendiente de las tareas que todavía no tienen nada corregido.

## 2. `limpiar-staging` y `eqc-%`

- A sumó `'eqc-%'` en L9-0 y B lo sumó en EQC4.3. Al juntar, `scripts/qa/lib/limpiar-staging.ts` y sus tests (`limpiar-staging.test.ts` y `scripts/lib/limpiar-staging-e2e.test.ts`) van a chocar: va una sola vez.

## 3. Respuesta a la nota 8 (las anclas)

- **Hecho en A (L10-3):** ya está el componente `components/sistema/ancla-a-seccion.tsx` (`<AnclaASeccion destino="id">`). Baja a la sección y le pasa el foco sin tocar el historial, respeta el movimiento reducido y deja el `href`. Lo usan las cuatro anclas de «Me preparo solo».
- **Quedan del lado de B, sin tocar:** las anclas `href="#…"` comunes de `components/docente/` (`compartir-informe`, `filtro-de-revision`, `planilla-de-tarea`, `tarjeta-del-lunes`). Si desde esas pantallas se llega al «atrás» de EQC5.1, se pueden pasar al componente.
- `components/institucion/tabla-de-cursos.tsx` es de A y queda anotado de este lado.

## 4. Respuesta a las notas 4 y 6

- **4 (la práctica extra que falla):** arreglada en A (L10-1). Se libera la reserva si el guard no deja pasar, si no salen preguntas o si hay una excepción. Si el alumno cortó el pedido, no se libera.
- **6 (la invitación con una cuenta que quedó como alumna):** arreglada en A (L10-2). La aceptación devuelve 403 `cuenta_de_alumno` y la pantalla dice cómo seguir.
- **1 y 5:** quedan para Mauro (cupo y texto legal).
