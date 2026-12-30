# Borrar tu cuenta · BORRADOR para que Mauro apruebe (no está publicado)

Decisiones J7 y J8 (28/12), O6 y O8 (29/12: un año y 30 días). Va a `/privacidad` como una sección nueva después de «6. Derechos ARCO», solo si Mauro lo aprueba. Al publicar, actualizar `LEGAL_LAST_UPDATED` en `lib/legal-config.ts`. Conviene publicarlo cuando la 086, la 087 y la 088 ya corrieron **y el equipo A conectó su parte de J6** (el descuento por referido, el tope de 5 y el código del 100 %): antes de eso, el texto promete cosas que la app todavía no hace.

## Texto propuesto para `/privacidad`

**Borrar tu cuenta.** Si tenés una cuenta, la podés borrar vos desde «Mi cuenta», sin escribirnos. Antes de borrarla te mostramos qué se pierde. No se puede deshacer. En tres casos hay que resolver algo antes, y la pantalla te dice qué: si tenés un pago sin terminar, si sos la única persona que coordina un instituto o si administrás MaestrIA.

*Qué se borra.* Tu nombre, tu email, tu acceso y lo que hiciste con esa cuenta: si sos docente, tus materias, tareas, cursos y grupos; si sos alumno, tus respuestas, tus notas, tu progreso y tus materias de «Me preparo solo».

*Qué queda, sin tu nombre ni tu email.*
- Los pagos que hiciste, porque los necesitamos para la contabilidad.
- Cuánto se usó la inteligencia artificial, para controlar el gasto.
- El texto de los reportes de problemas que nos mandaste. Si en ese texto pusiste tu nombre u otro dato, sigue ahí: pedinos que lo saquemos.
- Si sos docente, las devoluciones que les escribiste a tus alumnos, en el historial de cada uno.

*El código con el que te reconocemos si volvés.* Para que borrar la cuenta y crear otra no devuelva la prueba gratis, los límites de uso ni los descuentos, guardamos un código que se calcula a partir de tu email. Con ese código no podemos escribirte, pero si volvés a entrar con el mismo email sabemos que es la misma cuenta. Junto al código guardamos solo lo que ya habías usado: la fecha de tu prueba, los códigos de descuento, si habías hecho un pago, cuánto usaste en el último mes y cuántas materias de «Me preparo solo» tenías.
- Lo que solo sirve para los límites del mes se borra a los 31 días.
- Lo de los descuentos y las materias se borra al año.
- La fecha de tu prueba gratis se guarda hasta que vuelvas. Si no querés que lo guardemos, pedínoslo por email.

*Copias de seguridad.* Hacemos copias de la base de datos por si algo falla. Tus datos pueden seguir en esas copias 30 días después de borrar la cuenta. Después desaparecen también de ahí.

*Lo que ya salió de MaestrIA.* No podemos borrar los emails que ya mandamos, por ejemplo un informe que tu docente compartió. Si aceptaste las cookies de publicidad, tampoco lo que ya se le envió a Meta: eso se pide directamente a Meta.

*Si entraste sin cuenta.* Tu docente puede sacarte del grupo y pedirnos que borremos tus datos.

## Qué hay detrás de cada frase (para que Mauro lo verifique)

| Frase | De dónde sale |
|---|---|
| Se borra desde «Mi cuenta» | `lib/baja-de-cuenta-server.ts`, en `main` desde la #599 |
| Los pagos quedan sin la persona | Migración 086, ya corrida |
| El uso de la IA queda sin la persona | Migración 087, en la PR de EQE4: **todavía no corrió** |
| El código calculado del email | Un HMAC con el secreto del servidor (`lib/marca-de-cuenta-borrada.ts`). Es un dato seudónimo, no anónimo: por eso se dice |
| 31 días | `DIAS_CON_MARCA`. La limpieza corre cuando otra persona borra su cuenta o entra; si nadie lo hiciera, tardaría más |
| Los descuentos y las materias, un año | O6. `DIAS_CON_BENEFICIOS`, migración 088 (EQE5.1, J6): **todavía no corrió**. Se borra cuando alguien entra a la app después de ese día |
| La fecha de la prueba, hasta que vuelva | J7 |
| 30 días de copias | Hay dos copias: la de la app guarda 14 días (`lib/respaldo.ts`), y la cifrada de GitHub, los últimos **30 archivos**, uno por día (`docs/backups.md`). J8 decía 14: vale la más larga. Son 30 archivos y no 30 días: si alguna noche falla, el plazo se estira. O8: dice 30 días |

## Para decidir antes de publicar

1. **«Pedínoslo por email».** Hoy no hay botón para borrar ese código: habría que hacerlo a mano. Si se publica la frase, hay que cumplirla.
2. Conviene que lo mire quien asesore en lo legal: el texto describe lo que hace la app y no es una opinión jurídica.
