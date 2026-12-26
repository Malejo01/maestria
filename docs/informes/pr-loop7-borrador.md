`loop7`: el piloto institucional sigue con las decisiones de Mauro del 21/12 (COM) y del 22/12 (E1–E13). El banco de preguntas por programa baja el costo por alumno gratis, el instituto tiene calendario y pases, «¿Cómo te fue en la mesa?», el informe del piloto, el aviso de la materia pedida y el lado docente y admin del piloto más firme (DE). **No mergear sin correr antes los pasos de abajo.**

## Pasos para publicar, en orden

1. **Respaldo.** Antes de las migraciones, sacá un punto de restauración de Neon, como dice [docs/backups.md](docs/backups.md).
2. **Migraciones en producción, en este orden y antes del merge.** Cada una tiene su válvula: sin la tabla, esa función no aparece y la app no se rompe.
   ```bash
   npx tsx scripts/run-migration-080.ts   # banco de preguntas por programa (COM2)
   npx tsx scripts/run-migration-081.ts   # calendario del instituto y pases_del_instituto (COM4b)
   npx tsx scripts/run-migration-082.ts   # «¿Cómo te fue en la mesa?» (COM6)
   npx tsx scripts/run-migration-083.ts   # aviso cuando se publica la materia pedida (COM8)
   ```
   Todas son aditivas. Cada runner pide el id del proyecto Neon antes de escribir (o `CONFIRM_PRODUCTION=<id>`).
   - **Antes de la 081, decidí** si `pases_del_instituto` entra en el respaldo. Hoy queda afuera porque, si no, el respaldo falla en una base sin la 081.
3. **Variables en Vercel → Production, antes del merge.** Los valores son tus decisiones del 22/12 (E1, E2, E3, E6); el código no trae ningún precio escrito.
   | Variable | Valor | Para qué |
   |---|---|---|
   | `MAESTRIA_INSTITUCIONES` | `1` | **Falta en Production.** Prende el instituto: la ficha del admin, las docentes y las invitaciones. `MAESTRIA_INSTITUCIONES_CURSOS=1` solo funciona con esta variable (`lib/cursos-institucion.ts:49`), así que sin ella los cursos de `loop6` no andan. Confirmá que `MAESTRIA_INSTITUCIONES_CURSOS=1` también esté. |
   | `MAESTRIA_PILOTO_GRATIS_HASTA` | `2027-03-15` | E2 · el portal es gratis también para quien entra con Google hasta ese día inclusive (día argentino). Con una fecha pasada vuelve el 402 (COM4a). |
   | `MAESTRIA_PRECIO_PASE_MESA_MATERIA` | `10000` | E1 · una materia por mesa (con el 40 %: $6.000) |
   | `MAESTRIA_PRECIO_PASE_MESA_TODAS` | `18000` | E1 · todas mis materias de esta mesa (con el 40 %: $10.800) |
   | `MAESTRIA_PRECIO_PASE_CUATRIMESTRAL` | `25000` | E1 · cuatrimestral (con el 40 %: $15.000) |
   | `MAESTRIA_DESCUENTO_INSTITUTO_PCT` | `40` | E1 · el beneficio automático del instituto (COM3). Si ya está, dejalo. |
   | `AI_GUEST_DAILY_BUDGET_USD` | `10` | E3 · el pozo diario de IA de los invitados (hoy está en 6). |
   | `MAESTRIA_AVISO_MATERIA_PUBLICADA` | `1` | E6 · el mail cuando se publica la materia pedida (COM8). Necesita la 083. |
   | `MAESTRIA_MAILS_ACTIVOS` | `1` | E6 · solo si no está. Los mails salen además con `AUTH_RESEND_KEY` y `AUTH_EMAIL_FROM`, que ya usa el ingreso por email. |
   | `MAESTRIA_BANCO_TOPE_USD_POR_LOTE` | `0.5` (recomendado) | COM2 · el tope de gasto, en USD, de cada lote del botón «Armar banco». **Sin esta variable el botón no aparece, y en producción el banco no se puede armar de otra forma.** En staging, una unidad costó unos USD 0,2. |
   | `MAESTRIA_BANCO_DEL_PROGRAMA` | `1` | COM2 · la práctica gratis sale del banco del programa. **Prendela después del paso 5**, cuando el banco de los programas reales esté armado; sin ella genera como hoy. |

   Opcionales:
   - `MAESTRIA_BASICO_TOPE` (COM5) queda **apagada por defecto**. Si la prendés, los cupos por mes son 1 diagnóstico y 4 prácticas; los cambian `MAESTRIA_BASICO_DIAGNOSTICOS_POR_MES` y `MAESTRIA_BASICO_PRACTICAS_POR_MES`.
   - Si falta el precio de un pase o el calendario del instituto, se ofrece el pase de siempre (COM4d).
4. **Mergeá esta PR.**
5. **Después, para el banco** (y recién entonces `MAESTRIA_BANCO_DEL_PROGRAMA=1` y *Redeploy*): en producción el banco se arma desde la app. El script `scripts/armar-banco-del-programa.ts` se niega a correr contra producción (línea 286) y es solo para staging. Por cada programa publicado del instituto:
   - entrá a `/admin/programas/<programa>`, sección «Banco de preguntas»;
   - tocá «Armar banco de la unidad N», de a una unidad. El diálogo muestra el estimado (caso típico y caso caro) y el tope del lote, y no se gasta nada hasta que confirmes;
   - si un lote llega al tope, se frena. Lo generado queda guardado y podés volver a armar la unidad.
   En staging, 6 unidades de dos programas costaron USD 1,21 en total.
6. **Textos:** los 172 de [docs/calidad/textos-para-aprobar-2026-12-22.md](docs/calidad/textos-para-aprobar-2026-12-22.md) están aprobados (E12, E13) y aplicados. Quedan **dos textos nuevos de privacidad** que salieron de E11 y no estaban en tu lista. Están en Borrador y ya se muestran, porque el texto de antes era falso en ese caso:
   - el consentimiento de la alumna cuando la docente de su curso es la coordinación: «… Tu docente además coordina el instituto: fuera de tu docente, nadie del instituto ve esto.» (`CURSOS_INSTITUTO.consentimiento.textoSiCoordina`, versión propia `curso-2026-12-v1-coord`);
   - el seguimiento de la coordinación: «Ves el nombre de cada persona: es lo que cada una aceptó compartir con vos como su docente. Fuera de vos, nadie del instituto ve esto.» (`SEGUIMIENTO_CURSO.noEsAnonimoSiCoordina`).
   Si querés otra redacción, se cambia solo en `lib/textos.ts`. `PORTAL_MATERIA.detallePortal` (P3-16b) también sigue en Borrador: no estaba entre los 172.

**Para volver atrás:** sacá la variable de la función que falle y hacé *Redeploy*. Las tablas nuevas quedan, sin borrar datos.

## Qué trae

**El costo del piloto (COM1, COM2)**
- **COM1:** suben los topes del portal: 150 altas por hora por IP y 200 vistas del link de curso.
- **COM2:** el banco de preguntas por programa (080).
  - La práctica gratis sale del banco, y lo que ya está en el banco pasa a la alumna que se suma. El admin lo arma y lo ve. El pase también suma preguntas al banco (COM2f).
  - **COM2h**, medido con IA real en staging: en Ciencias Sociales, con el banco, la práctica cuesta el 5,4 % de lo de antes, y la primera pregunta llega en 4,5 s en vez de 11 a 12. Análisis quedó «sin datos» ([informe](docs/calidad/com2-costo-por-alumno-2026-12-22.md)).
  - **COM2i:** el armado dice por qué descarta cada pregunta.

**El acceso de la alumna del instituto (COM3–COM5)**
- **COM3:** el descuento del instituto lo decide el servidor.
- **COM4a:** el piloto gratis hasta `MAESTRIA_PILOTO_GRATIS_HASTA`; arregla el P0 del 402 para quien entra con Google.
- **COM4b–d:** el calendario del instituto (081) y sus tres pases. Si falta el precio o el calendario, se ofrece el pase de siempre.
- **COM5:** el tope mensual del básico, apagado por defecto.

**Lo que ve el instituto (COM6–COM8)**
- **COM6:** «¿Cómo te fue en la mesa?» (082).
- **COM7:** el informe del piloto en `/admin/instituciones/[id]/informe`, en solo lectura.
- **COM8:** el aviso de la materia pedida cuando se publica (083), apagado por defecto.
- **COM8c:** «Avisame por mail» en «Pedí tu materia» aparece solo si el mail puede salir (variable prendida, mails activos y la 083 corrida). Si no, el email no se guarda.

**La ux de la alumna y del admin (COM9, P3-16, P3-17)**
- **COM9a–COM9g:** el cuestionario a pantalla completa es un diálogo modal, con el fondo inerte y el foco adentro. «Reportar un problema» está dentro de esa capa y, abierto sobre el cuestionario, es el diálogo de arriba.
- **COM9h:** con la capa abierta vuelven a andar los atajos de teclado (Esc, números, Enter).
- **P3-16:** un toque a una unidad en «Elegí qué practicar».
- **P3-17:** la tarjeta «Tu avance» en la materia. Los textos están en Borrador.

**El lado docente y el admin del piloto (DE + DD6)**
- Los links de los cursos: «Nuevo link» y «Copiar link» sin pedidos que se crucen.
- El foco y los anuncios para lector de pantalla.
- El seguimiento real ya no se titula «de ejemplo».
- El link de invitación usa el dominio correcto (DE3).
- «Ir al inicio» vuelve a ser un botón en el link de curso que no sirve (DD6).
- axe recorre el lado docente (DE6).

**Tus decisiones del 22/12 (tanda E22)**
- **E5:** la frase sobre el nivel por tema en la política de privacidad (2.3) y P3-18: «Qué cambió» se dibuja en el servidor con una cookie de un día (un dígito por tema, sin nombres) y deja de mover la materia al volver de una práctica.
- **E8:** la invitación a la docente dice «Quien administra el instituto en MaestrIA va a ver el conjunto de tus cursos…».
- **E9:** un solo vocabulario de niveles: Bien / Regular / Flojo / Sin datos. «Tu avance» y «Mis materias» dicen «2 temas en Flojo».
- **E11:** la coordinación que da clases arma sus propios cursos del instituto, como cualquier docente. Sigue sin ver los cursos ni los alumnos de las otras docentes.
- **E12 y E13:** los 172 textos aprobados, con tus seis detalles. El cobro del pase en Mercado Pago muestra la fecha calculada («hasta el 22/2/2027»), el tope del básico dice «El 1 de febrero tenés 4 más», el informe dice «48 % de aciertos» y «Prácticas por estudiante», y el invitado lee una sola frase para el pase.
- **Pases (revisión de E13):** la fecha que ve la alumna en Mercado Pago se guarda en el pago, y el pase se acredita con la mayor entre esa y la de siempre (examen + 7 o hoy + 7). Nunca recibe menos de lo que leyó, ni menos que antes. El monto no cambia y los pagos viejos se acreditan como antes.
- **Las fechas del pase** («Vale hasta…», «hasta el…») salen del fin del turno del calendario del instituto, no de `MAESTRIA_PILOTO_GRATIS_HASTA`: son el vencimiento real del pase. Para que digan 15/3/2027, el turno del calendario tiene que terminar ese día.
- **E4, E7 y E10** quedan como estaban: el tope del portal ya era de 150 por hora.

**Mediciones, sin cambios de conducta**
- **CZ5:** el pensamiento apagado en corregir, el TP, la pista y la generación ([informe](docs/calidad/esfuerzo-otros-usos-cz5-2026-12-22.md)).

## Verificación
- **Sobre `loop7/integracion` (23/12):** la suite completa dio 15773 en verde y ninguno en rojo. El build y `tsc` también pasan.
- **e2e sin IA de la tanda E22** (contra staging): `e22-coordinacion-arma-cursos`, `bz-seguimiento`, `cx1`, `cw1`, `cw2`, `cw3`, `bw1b`, `com8b`, `p316`, `bv-portal`, `az-progreso` y `ar1-martin` en verde. `com5` dio 10/10 con `MAESTRIA_BASICO_TOPE=1` y el piloto vencido.
- **El CLS de P3-18** (en build de producción contra staging, al volver de una práctica): sin P3-18 daba 0,11 a 390 y 0,02 a 1280; con P3-18 da 0 en los dos anchos. Se midió sin gastar IA.
- **e2e de E11 con una alumna:** acepta en un curso de la coordinación, lee la variante y queda con su versión; la coordinación la ve con su texto (4/4).
- **Revisiones de E22:** cuatro bloqueantes, todos arreglados. Eran dos guardias, un test con un texto viejo y el consentimiento cuando la docente es la coordinación. La acreditación del pase y el consentimiento volvieron a revisarse sin bloqueantes.
- Regresión e2e sin IA de `loop7/pre` (173 specs, 22/12): todo en verde salvo `ar2-accesibilidad`, del lado docente y anotado para el equipo B.
- Después de COM8c, los e2e sin IA del portal, el banco, el cuestionario y el pedido: 48 en verde y 2 salteados.
- Con IA real sobre `loop7/pre` (staging): el recorrido de la demo (BV7) 3 de 3 y el del portal (BW6) 5 de 5.
- Revisión de las válvulas 080–083: ninguna ruta da 500 si falta una migración, ni con su variable prendida sin ella.

## Para Mauro
- Los textos en Borrador: la lista está en [docs/calidad/textos-para-aprobar-2026-12-22.md](docs/calidad/textos-para-aprobar-2026-12-22.md).
- Las decisiones abiertas de COM: el informe general, en «Para Mauro».

🤖 Generated with [Claude Code](https://claude.com/claude-code)
