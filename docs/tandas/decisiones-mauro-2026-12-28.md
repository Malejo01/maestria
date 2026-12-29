# Decisiones de Mauro · 28/12, 01:15

| # | Decisión | Equipo |
|---|---|---|
| **G1** | **Las preguntas del banco que no pasan las reglas nuevas de L31 se retiran.** El script se prepara por `db-target`, con staging por defecto, en seco sin `--aplicar` y con `retirada_motivo`. Mauro lo corre en producción, o Claude con su OK. | A |
| **G2** | **El ensayo y el «Parcial» dan puntaje parcial:** la corrección asigna una parte del puntaje y la docente lo puede ajustar. El resto de los tipos sigue entero o nada. | B |
| **G3** | **Cada persona puede cambiar su nombre y borrar su cuenta desde la app.** Borrarla pide confirmación y dice qué se pierde. Si hace falta una migración, el número se pide a A, y Mauro la corre. Cualquier texto legal nuevo va a «Para Mauro». | B |
| **G4** | **Si la docente corrige una clave mal puesta, se recalculan las notas ya puestas**, con un aviso de cuántas cambiaron. Las alumnas ven la nota nueva. | B |

Además, la migración 084 **ya corrió en staging y en producción** el 27/12.

# Decisiones de Mauro · 28/12, 11:15

| # | Decisión | Equipo |
|---|---|---|
| **H1** | **Pase con el examen ya pasado y sin cupo: se saca la oferta.** | A |
| **H2** | **El pase se sigue ofreciendo el día del examen**, hasta ese día inclusive. | A |
| **H3** | **Las preferencias de Mercado Pago vencen a los 7 días.** | A |
| **H4** | **Las docentes de un curso del instituto no pagan aparte:** durante el piloto (hasta el 15/3/2027, E2) usan MaestrIA gratis en sus cursos del instituto, sin «Terminó tu prueba» ni el bloqueo del plan. Lo comercial que vaya más allá de eso va a «Para Mauro». | A |
| **H5** | **La coordinación sí ve los totales de los cursos con link, sin nombres.** **Antes** se cambia el texto de privacidad que hoy promete lo contrario: el texto nuevo va a Borrador y Mauro lo aprueba. Hasta entonces no se muestra nada. | A |
| **H6** | **El consumo de IA de las cuentas borradas se conserva,** sin datos personales: sigue sumando en el tope del día y no devuelve la prueba ni los cupos. Lleva una migración: el número se pide a A, y Mauro la corre. | B |
| **H7** | **Plan vigente y borrar la cuenta:** va el texto de B tal cual, «Se pierde al borrar la cuenta y la plata no se devuelve automáticamente». | B |
| **H8** | **Las respuestas cortas que la IA da por parciales esperan la revisión de la docente** antes de contar en la nota. | B |

## Operativo
- **Los retiros los corre Claude en producción, desde la PC de Mauro** (OK de Mauro): las 15 de F8 y las no aptas de G1. Primero en seco y, si cierra, con `--aplicar`.
- **Gasto aprobado: hasta USD 5.** Unos USD 3 en lotes nuevos para las unidades más usadas y hasta USD 2 para volver a medir. Lo hace Claude.

# Decisiones de Mauro · 28/12, 16:00

| # | Decisión | Equipo |
|---|---|---|
| **I1** | **Los pases por turno del instituto siguen la misma regla de H1:** si el examen ya pasó y no queda cupo, no se ofrecen. | A |
| **I2** | **Quedan aprobados los textos de privacidad de H5:** `textoConTotales`, `noEsAnonimoConTotales` y `cursosVacioConTotales` («…la coordinación del instituto ve solo totales de los cursos con link, sin nombres ni mails de alumnos»). Salen de Borrador. `MAESTRIA_COORDINACION_TOTALES_LINK` la prende Claude en Production cuando la PR esté publicada. | A |
| **I3** | **En los totales de la coordinación entra solo quien aceptó el texto nuevo.** Arrancan vacíos y se van llenando. | A |
| **I4** | **La 086 la corre Claude** desde la PC de Mauro, primero en staging y después en producción, con el OK de Mauro del 28/12 16:00. | B |

# Decisiones de Mauro · 28/12, 23:40

| # | Decisión | Equipo |
|---|---|---|
| **J1** | **Quedan aprobados los tres textos nuevos del pase (L41).** El pase vale hasta 7 días después del examen, o 7 días desde que se paga si no hay fecha. | A |
| **J2** | **Migración 085:** una columna de materia en el registro de IA, para que lo generado en el curso del instituto no cuente en el plan personal de la docente. Va con válvula y la corre Claude: primero staging, después producción. | A |
| **J3** | **La materia del instituto se limita:** solo los grupos del curso del instituto y su programa, sin renombrarla ni cambiarle el programa. Así no aloja gratis a alumnos particulares durante el piloto. | A |
| **J4** | **Después del 15/3/2027,** los cursos del instituto cuentan como los del plan personal de la docente. Se le avisa 15 días antes (el 28/2), en «Hoy» y por mail si están activos. | A |
| **J5** | **Al cerrar un curso del instituto, sus alumnos vuelven a contar en el cupo de la docente,** con un aviso en el diálogo de cerrar: cuántos pasan a su cupo y si el plan le queda corto. | A |
| **J6** | **Borrar la cuenta y volver no devuelve beneficios:** se conservan lo gratis de las materias personales y el tope de 5, y no se pueden volver a usar el código de descuento ni el descuento por referido. | B, coordinado con A en lo de planes |
| **J7** | **El seudónimo del email de H6** (31 días, salvo el de quien ya usó la prueba) queda bien, y la política de privacidad lo dice. | B |
| **J8** | **Política de privacidad:** B escribe un borrador de la sección de borrar la cuenta (las copias de seguridad hasta 14 días, lo que queda sin nombre, lo ya enviado por mail o a Meta y el seudónimo). Queda en Borrador, sin publicar, hasta que Mauro lo apruebe. | B |
| **J9** | **El email de soporte sigue siendo el de las páginas legales.** | B |
| **J10** | **Se aprueban:** «No contar esta pregunta» (con recálculo como en G4); devolver la práctica extra que falla; «Sumarme con el código de otro profe»; nada de coma decimal en las materias de programación; que «Hoy» nombre primero la tarea recién cerrada; que reabrir un curso en el plan Aula se frene con el tope; corregir en producción las filas de «A reforzar» con `classroom-N` (con script por db-target, en seco; lo corre Claude); y las Novedades de diciembre (a Borrador). | B |
| **J11** | **Esta semana, si da el tiempo:** otro intento a un solo alumno (migración); avisarle al alumno cuando una tarea cambia de fecha o se reabre (migración); y «Ver como alumno» con un curso real. Los números de migración se los pide B a A. | B |

Lo de I1 a I4 (16:00) sigue valiendo: los equipos no lo habían recibido.
