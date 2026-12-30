# Decisiones de Mauro · 29/12, noche (O1–O11)

Responden todo lo que A y B dejaron en «Para Mauro» el 29/12 a la tarde. **Los merges de #601 y #603 quedan para el 30/12 a la mañana**: esta noche nadie espera un merge.

## Equipo A
| # | Decisión |
|---|---|
| **O1 (K7)** | **Sí: un «Quitar» en la ficha del admin**, solo para el admin, con su excepción en la guardia de seguridad. Antes de quitar, un aviso dice cuántos cursos se cierran. Texto a Borrador. |
| **O2 (K8)** | **Sí: el alumno de un curso cerrado puede dejar de sumar** en los totales que se conservan. La casilla sigue. |
| **O3 (K12)** | **Sí: con un plan pago pasado de cupo, los alumnos que quedan afuera no reciben tareas nuevas**, y el diálogo lo dice. Siguen viendo lo anterior. |
| **O4 (K10)** | **Opción A: el gratis de 35 deja de existir solo para la docente particular**, como se está haciendo. Lo de la docente de curso se decide antes del 15/2. |
| **O5 (K21)** | **Claude arma el banco en producción** para las 5 materias con unidades sin banco (8, 7, 5, 3 y 1: 9 unidades), con el tope de USD 0,50 por lote y hasta USD 5 en total, antes del 11/1. A no hace nada en producción: si el estimador o el botón necesitan algo, lo deja en «Para Mauro». |

## Equipo B
| # | Decisión |
|---|---|
| **O6 (J6)** | **Los beneficios de una cuenta borrada se guardan un año**, no sin plazo. |
| **O7 (J6)** | **Sí: las materias borradas siguen ocupando lugar** en el tope de 5. |
| **O8 (J8)** | **La política dice 30 días** para las copias de seguridad. No se toca la copia de GitHub. |
| **O9 (J10)** | **«Lo nuevo de diciembre» se publica el 31/12 tal cual**, sumando lo de EQE5 solo si ya está en `main`. Claude chequea antes que cada punto esté en producción. |
| **O10 (K14)** | **Se aprueban los textos de «Tu plan»**: salen de Borrador. |
| **O11** | **Esta noche B no espera la #601**: apila EQE5 → EQE6 → EQE7 sobre `loopB3/eqe4`, deja cada PR lista para abrir y sigue con J11 (otro intento a un solo alumno, aviso de cambio de fecha, «Ver como alumno» con un curso real) y después con la accesibilidad y el rendimiento del alumno. La 087 la corre Claude después del merge, no B. |

## Orden de publicación (30/12 a la mañana)
1. Claude: respaldo de producción en Neon.
2. Mauro: merge de la #601, esperar el deploy READY.
3. Claude: la 087 en staging y en producción.
4. Mauro: merge de la #603 (no choca con la #601; probado), esperar el deploy READY.
5. Claude: la 085, 091, 092 y 093 en producción (en staging ya están), y `MAESTRIA_COORDINACION_TOTALES_LINK=1`.
6. B abre la PR de EQE5; A sigue con su PR de L59.
