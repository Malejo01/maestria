# Escuelas e institutos · diseño y primer corte (BC)

Estado: diseño (BC1) y un primer corte detrás de una válvula (BC2). Nada de esto se ve sin `MAESTRIA_INSTITUCIONES=1` y sin la migración 066. **No hay precios ni planes**: es una decisión de Mauro (ver las preguntas, al final).

## Qué problema resuelve
Hoy cada docente usa MaestrIA solo, con su plan. Una escuela o un instituto quiere dos cosas que un docente suelto no puede darle:
1. **Que sus docentes se sumen sin trámite**, y que alguien pague y administre por todos.
2. **Que la coordinación vea cómo viene la escuela** (qué cursos usan la app, cuánto entregan, qué temas cuestan más) sin espiar a nadie.

Y una tercera, más adelante: que dos docentes de la misma cátedra no armen todo dos veces.

## Qué se reutiliza del modelo actual
| Pieza | Cómo entra |
|---|---|
| `teacher_programs` (el temario de un docente) | Sigue siendo del docente. Es la unidad que, más adelante, se comparte dentro de la cátedra. |
| `classrooms` (grupos o cursos, modalidad curso) | Sin cambios. La coordinación los ve **a través del docente**: un curso entra en la institución porque su `teacher_id` integra la institución. No hay columna nueva en `classrooms`. |
| `classroom_assignments`, `quiz_attempts`, `quiz_answers` | Fuente de los agregados (entregas por curso, aciertos por tema). Solo se leen, y solo se cuentan. |
| Plan «Institución» de `/precios` (hoy «Hablemos», `PRECIOS.institucionTitulo`) | Es la puerta comercial. El primer corte no la toca: una institución se da de alta a mano (administración). |
| `ADMIN_EMAILS` y `/api/admin/*` | Quién da de alta una institución en el primer corte. |
| Mails con una sola puerta (`lib/email/enviar-server.ts`) | Si más adelante se manda la invitación por mail, pasa por ahí. En el primer corte la invitación es un link que la coordinación copia. |

## 1. Quién paga, quién administra, cómo se suman los docentes

**Roles (dos, a propósito):**
- `coordinacion`: ve el panel de la institución e invita docentes. Es también un docente (puede tener sus propios cursos, que cuentan como los de cualquiera).
- `docente`: integra la institución, sigue usando todo como antes. No ve el panel.

**Cómo se suman (primer corte): invitación por link.** La coordinación genera un link; sirve **una sola vez** y **vence a los 7 días**. En la base queda solo el hash del token (sha256), nunca el token. El docente abre el link con su sesión, ve a qué institución lo invitan y **qué va a ver la coordinación**, y acepta con un botón. Un docente integra **una** institución (índice único), decisión conservadora que se levanta soltando el índice.

**Dominio de mail (`@colegio.edu.ar` entra solo): no se hace en el primer corte.** Ventaja: cero fricción. Riesgos: cualquiera con un mail del dominio entra sin que nadie lo apruebe, hay docentes con dos mails, y muchos colegios usan Gmail común. Si se hace, que sea **con aprobación de la coordinación**, no automático. Va a la lista de preguntas.

**Quién paga:** sin decidir (pregunta 1). Las dos formas razonables: (a) la institución paga un monto por docente o por curso y los docentes quedan con el plan cubierto mientras integren la institución; (b) la institución no paga nada y es solo una vista (los docentes siguen pagando sus planes). El primer corte no toca `plan_nivel` ni nada de facturación.

**Quién administra:** la coordinación (invitar). Quitar a un docente y cambiar de coordinación quedan **fuera del primer corte** (se hace a mano en la base con un pedido a Mauro). Está en las preguntas porque sin eso no se puede salir a vender.

## 2. Materias compartidas entre docentes de la misma cátedra
**No está en el primer corte.** Propuesta para decidir:
- **Se comparte**: el temario (`teacher_programs`), de **solo lectura** para los demás de la cátedra, con la opción de «copiar a mi cuenta» para tocarlo; y el **banco de preguntas** compartido, donde cada pregunta conserva quién la escribió.
- **No se comparte**: los alumnos, las notas, las tareas ya entregadas y los cursos. Un curso es de un docente.
- **Tareas**: se pueden **copiar** de un colega (queda como una tarea nueva del que copia), no co-editar.
- Un grupo de cátedra sería una tabla chica más (`catedras`, `miembros_catedra`) colgada de la institución. Se diseña cuando haya respuesta a las preguntas 6 y 7.

## 3. Panel de coordinación (lo que hace el primer corte)
Una página de solo lectura, `/teacher/institucion` (también `/cuenta` suma un renglón «Mi institución», solo para la coordinación):
- **Cursos**: curso, materia, docente, alumnos, tareas y entregas.
- **Temas que más cuestan en toda la institución**: los 5 con menos aciertos, con el porcentaje y la cantidad de alumnos. Se calculan **solo con los cursos que se muestran** (los de 5 alumnos o más).
- **Invitar a un docente**: genera el link.

Lo que **no** hay, a propósito: notas individuales, ranking de alumnos, ranking de docentes, comparaciones entre cursos con juicio de valor, ni cualquier cosa que identifique a un alumno.

## 4. Privacidad: qué ve la coordinación y qué no
**Nunca**, en ninguna pantalla, API ni mail de la coordinación: nombres, mails o ids de alumnos, sus respuestas, el texto de las preguntas, ni los resultados de una persona.

**Umbral mínimo: 5 alumnos por celda.** Una celda es cada número que se muestra:
- Un curso con menos de 5 alumnos aparece con su nombre, materia y docente, pero **sin cantidad de alumnos**: «Pocos alumnos para mostrar».
- Las **entregas** de un curso se muestran solo si entregaron al menos 5 alumnos distintos (con 28 alumnos y 2 entregas, mostrar «3 entregas» diría casi quiénes son).
- Un **tema** entra en «los que más cuestan» solo si lo trabajaron al menos 5 alumnos distintos, **contando únicamente los cursos visibles**.

**Cómo se garantiza:** (1) las consultas devuelven solo conteos (un test lee el SQL y falla si aparece un nombre, un mail, una respuesta o el texto de una pregunta); (2) el umbral se aplica en una función pura con tests (`lib/instituciones.ts`); (3) la vista que se arma no tiene campos para personas.

**La resta, resuelta con una regla conservadora.** El umbral solo no alcanza: si el total de un tema (12 alumnos) se publica junto a los cursos grandes (8 alumnos), se puede deducir que un curso chico aportó 4. Por eso **los temas y cualquier total de la institución se calculan solo con los cursos visibles** (los de al menos 5 alumnos); un curso oculto no aporta a ningún agregado. La consulta recibe la lista de cursos visibles (`idsDeCursosVisibles`), y hay tests que lo documentan (`lib/instituciones.test.ts`, `lib/instituciones-server.test.ts`). El aviso de cursos con pocos alumnos no da el número cuando es uno solo («hay cursos con pocos alumnos»): «1 curso» ya apuntaría a uno en particular. El costo: lo que hicieron los cursos chicos no se ve en ningún total. Es lo que se quiere.

**Límites conocidos (se dicen, no se esconden):**
- **El conteo de entregas con exactamente 5 alumnos puede delatar comportamiento individual.** Un curso de 5 alumnos que muestra «entregas: 5» dice que cada uno entregó una; con «entregas: 12» y 5 alumnos, se sabe que alguien entregó varias veces (o que alguien no entregó y otro sí lo hizo muchas). El umbral protege de identificar a una persona en un curso chico, no de inferir hábitos de un grupo de 5. Si Mauro quiere más margen, la salida es subir el umbral (pregunta 8) o mostrar entregas solo como «la mayoría / pocos», sin número.
- **Mostrar los temas por curso** (pregunta 9) reabre la resta aunque se oculten los chicos: requiere supresión complementaria, y por eso no está.

**Consentimiento del docente.** Al aceptar la invitación el docente lee qué ve la coordinación (el texto está en la pantalla). Decisión pendiente: si además cada docente puede **elegir qué cursos** entran (pregunta 5). El primer corte incluye **todos los cursos abiertos** de los docentes que integran la institución.

**Los alumnos** no ven ni saben nada de esto en el primer corte. Si la institución es una escuela de menores, la política de privacidad y el texto para las familias tienen que decirlo antes de prender esto en producción (pregunta 4).

## 5. Qué hace el primer corte (BC2) y qué queda afuera
**Seguridad de las invitaciones:** el token es de 32 bytes al azar y en la base queda su hash (sha256), que se busca por igualdad en un índice único; no hace falta una comparación de tiempo constante porque la aplicación nunca compara el token. Hay un tope de **20 invitaciones vigentes** por institución. La página del link no manda el `Referer` (`referrer: no-referrer`). Un docente que ya integra otra institución recibe **409** (también si dos pedidos coinciden: lo frena el índice único).

**Hace:** las tablas `instituciones`, `miembros_institucion` e `invitaciones_institucion` (migración 066, aditiva); alta por administración (`POST /api/admin/instituciones`, solo `ADMIN_EMAILS`); invitar con link; aceptar la invitación; la página de coordinación; la siembra ficticia para staging (`scripts/seed-staging-institucion.ts`).

**Válvulas (dos):** `MAESTRIA_INSTITUCIONES=1` (sin ella, 404 en las rutas y nada en la interfaz ni consultas nuevas) y la migración 066 (`to_regclass`; sin ella, la app anda como antes).

**Afuera:** precios y planes, cobro, quitar docentes, invitar por mail o por dominio, materias compartidas, exportar, notificaciones a la coordinación, alta por la propia escuela.

## Preguntas para Mauro
1. **¿Quién paga y cómo?** ¿Un monto por docente, por curso, o por institución a medida («Hablemos»)? ¿Los docentes quedan con su plan cubierto mientras integren la institución? ¿Y si dejan de integrarla?
2. **¿Cómo se suman los docentes?** ¿Solo link (como está), link más dominio de mail con aprobación de la coordinación, o dominio automático?
3. **¿Quién da de alta una institución?** Hoy, solo administración (vos). ¿Querés que una escuela se arme sola desde la pantalla de planes? ¿Con qué control?
4. **¿Se vende a escuelas de menores?** Si sí: hace falta texto de privacidad para familias y un criterio sobre datos de menores antes de prender la válvula en producción. ¿Lo revisa alguien de afuera?
5. **¿Qué cursos entran?** Hoy, todos los abiertos de los docentes que integran. ¿Cada docente elige cuáles? ¿Puede un docente salirse y llevarse sus cursos?
6. **¿Hay cátedras?** Varios docentes de la misma materia que comparten temario y banco: ¿es un pedido real de las escuelas que ya hablaron con vos, o es futuro?
7. **¿Qué se comparte y con qué permisos?** Propuesta: temario de solo lectura más «copiar», banco compartido con autoría, tareas copiables. ¿Alguien edita lo de otro?
8. **El umbral: ¿5 alumnos te parece bien?** Más alto protege más y deja más cosas ocultas en cursos chicos (comunes en institutos y en terciarios). ¿Algún cliente real con cursos de menos de 10?
9. **¿La coordinación puede ver por curso los temas flojos?** Hoy solo a nivel institución y solo con los cursos visibles (por la resta). Por curso es más útil y más riesgoso; requiere supresión complementaria.
10. **¿Un docente en dos instituciones?** Hoy, una sola (índice único). Es común que un docente dé clases en dos colegios.
11. **¿Qué pasa con los datos si la institución deja de pagar o se da de baja?** ¿Los cursos y alumnos siguen siendo del docente? (Propuesta: sí, la institución solo es una vista.)
12. **¿Quitar a un docente y cambiar de coordinación?** Hoy se hace a mano. ¿Pantalla propia antes de la primera venta?
13. **¿Mail de invitación?** Hoy el link se copia y se manda por donde quiera la coordinación. ¿Querés que la app lo mande (pasaría por la puerta única de mails y su baja)?
14. **¿La coordinación recibe un resumen por mail** (como el del lunes del docente) o solo mira la página?
15. **Nombre para la gente:** el código dice «institución»; para una escuela secundaria y un instituto terciario suena distinto. ¿«Escuela», «Institución» o depende del tipo?

## Corte 2 (BG2): supuestos tomados

Mauro no contestó las 15 preguntas. El corte 2 asume lo más restrictivo para poder dejarlo listo y apagado (`MAESTRIA_INSTITUCIONES=1`, sin ella 404 y nada en la interfaz). **Mauro los confirma o los cambia.**

1. **Hay alumnos menores** (pregunta 4). La coordinación ve solo agregados por curso: alumnos activos, entregas y temas flojos. Nunca nombres, mails, ids, respuestas ni notas de un alumno.
2. **Umbral de 5** (pregunta 8) por celda: alumnos con menos de 5, entregas con menos de 5 alumnos que entregaron, y temas flojos de un curso con menos de 5 alumnos quedan ocultos.
3. **Supresión complementaria** (pregunta 9, temas por curso): la grilla es cursos por tres medidas (alumnos, entregas, temas flojos). Si una fila o columna queda con exactamente una celda oculta, se oculta otra de esa línea (la de menor valor positivo; un 0 se adivina), y se repite hasta que ninguna línea tenga una sola oculta. Así no se despeja por resta ni con el total. Ejemplo: tres cursos con 30, 12 y 3 alumnos; el de 3 se oculta por el umbral y, como solo, se despejaría con el total (45 - 30 - 12), también se oculta el de 12. Costo: un curso chico arrastra a otros; en una institución con pocos cursos puede quedar casi todo oculto. Es lo conservador.
4. **Totales**: el total que se muestra es la suma de lo visible, nunca el real. Los temas de toda la institución siguen calculándose solo con los cursos de 5 alumnos o más. Un curso de 5 o más que la supresión oculta en la grilla sí entra en esos temas (no delata a ningún curso chico).
5. **Temas flojos por curso**: un tema es flojo con menos de 60 % de aciertos y al menos 5 alumnos distintos; se muestran la cantidad y hasta 3 nombres. El 60 % es un supuesto (`PORCENTAJE_DE_TEMA_FLOJO`).
6. **Invitaciones**: siguen venciendo a los 7 días y siendo de un solo uso. La coordinación ve las sin usar (vigentes y vencidas): fecha de creación, vencimiento y estado, nunca el token ni su hash. Puede **revocarlas**.
7. **Revocar = borrar la fila** de la invitación. No hace falta migración. Trade-off: no queda registro de qué se revocó ni cuándo; si Mauro quiere auditoría hace falta una columna `revocada_el` (migración 068).
8. **Quitar a una docente**: solo la coordinación de esa institución, y con confirmación. Se borra únicamente su fila en `miembros_institucion`: conserva sus cursos y alumnos (la institución es solo una vista), deja de aparecer en los agregados (las consultas se unen a la membresía) y deja de ver la página de la institución (404). Para volver necesita una invitación nueva. Mismo trade-off de auditoría que el punto 7.
9. **A la coordinación no se la quita** (ni a sí misma ni a otra coordinación): cambiar de coordinación sigue siendo a mano (pregunta 12, a medias).
10. **Un docente, una institución** (pregunta 10) y **todos los cursos abiertos entran** (pregunta 5): sin cambios respecto del corte 1.
11. **Sin migración 068**: se resolvió sin tocar la base. El número 068 queda libre.
12. **Canal temporal residual (sin resolver):** la supresión complementaria se calcula con los datos de cada momento. Un curso de 5 alumnos o más que alterna entre visible y oculto (porque cambian los demás cursos, o entra y sale de la supresión) deja ver su valor al comparar dos días: el valor aparece un día y el total o los vecinos cambian al siguiente. No se resuelve en este corte (haría falta fijar qué se oculta, o publicar en periodos). Se acepta porque los datos son conteos de cursos de 5 alumnos o más, no personas.

## Corte 3 (CG): supuestos vigentes

Mauro tampoco contestó las 15 preguntas. La tanda CG (ítem CG3, decisión C36) toma **lo más estricto** y lo deja escrito, con su código y su test. Todo sigue detrás de `MAESTRIA_INSTITUCIONES=1` y `MAESTRIA_INSTITUCIONES_CURSOS=1`, apagadas en producción. **Mauro los confirma o los cambia.** Lo que cambia respecto del corte 2 es una sola cosa: **la coordinación deja de ver temas flojos por curso** (pregunta 9). Lo demás ya estaba así y ahora tiene su test por pregunta.

Los tests nuevos están en `tests/supuestos-institucion.test.ts` (los llamo «CG3»); los demás son guardianes y tests que ya existían.

| # | Supuesto vigente | Dónde vive | Qué lo fija | Si Mauro contesta otra cosa |
|---|---|---|---|---|
| 1 · Quién paga | Nadie paga nada nuevo: portal y cursos no tocan planes, pase ni cupos. | Ausencia: ningún archivo de `lib/cursos-institucion*`, `lib/instituciones*`, `lib/portal-*`, rutas y componentes institucionales importa `planes`, `pagos`, `mercadopago` ni `plan-del-panel`. Los cursos del instituto son otra tabla (`cursos_institucion`, 076), no `classrooms`: los cupos y planes siguen contando aulas. | CG3: «ninguno toca planes, pagos ni cupos». Sin test de lo que *no* se cobra: es una ausencia. | Un precio pide diseño aparte (monto por docente, curso o institución), la columna de plan en `instituciones` (migración nueva) y tocar `lib/planes*.ts`; hoy no hay nada que apagar. |
| 2 · Cómo se suman los docentes | Solo con un link de **un uso** que **vence a los 7 días**; nada por dominio de mail. | `DIAS_DE_UNA_INVITACION = 7` y `venceElDe` en `lib/instituciones.ts`; `crearInvitacion` y `unirseConInvitacion` (`usada_el IS NULL AND vence_el > NOW()`, `SET usada_el = NOW()`) en `lib/instituciones-server.ts`; tabla `invitaciones_institucion` (066). | CG3: la constante, el vencimiento exacto, la sentencia de un uso y que el archivo no habla de dominios. Además `lib/instituciones.test.ts` («vence a los 7 días») y `tests/seguridad-links.test.ts`. | Cambiar `DIAS_DE_UNA_INVITACION` (y su test); por dominio exige una columna `dominio` en `instituciones` y una aprobación de la coordinación: pantalla y migración. |
| 3 · Quién da de alta un instituto | Solo el admin. | `crearInstitucion` (`lib/instituciones-server.ts`) detrás de la ruta de admin; la coordinación no tiene ruta de alta. | `lib/instituciones-rutas.test.ts` («el alta de instituciones es solo del administrador»). | Un alta por la propia escuela es una ruta y una pantalla nuevas con su control; hoy se decide quitando la restricción de admin en esa ruta, nada más. |
| 4 · Menores | Se asume que hay: **cursos solo en programas de nivel Superior**; **solo cuentas comparten, un invitado nunca**; **sin mails** a alumnos; `mayor_de_18_el` no habilita nada. | Nivel: `p.nivel = 'Superior'` en `lib/cursos-institucion-server.ts` (`cursosDeLaDocente`, `crearCurso`, `renovarLink`, `cursoDelLink`, `leerVistaDelCurso`) y `lib/cerrar-cursos-server.ts` (ADR BZ0 §4). Invitado: `sumarse` corta con `esInvitado` y la sentencia exige `u.is_guest = FALSE` (ADR BZ0 §5); la vista filtra `u.is_guest = FALSE`. Sin mails: ver 13. | CG3: cada consulta que da o crea datos del curso exige Superior y la lista cerrada de las que no lo piden (cerrar, quitar y las que reciben un curso ya resuelto) no crece; `sumarse` con `is_guest`; nadie nombra `mayor_de_18`. Más `lib/cursos-institucion-bz2.test.ts`, `lib/cursos-institucion-vista.test.ts` y `tests/vista-del-curso-guardian.test.ts`. | Si no hay menores: quitar `nivel = 'Superior'` de esas consultas y de su test (hoy es una condición en cada SQL, no una variable). Si un invitado puede compartir: sacar `esInvitado` y `is_guest` de `sumarse` y de la vista, y revisar el claim (`lib/destinatario-server.ts`) y la unión de BS0b. Una declaración de mayor de 18 usaría `users.mayor_de_18_el` (040): hoy no se lee. |
| 5 · Qué cursos entran | Para la coordinación, **solo los grupos abiertos de sus docentes** (`classrooms`), en agregados con umbral; **los cursos del instituto (076) no entran, ni la lista**. | `vistaDeCoordinacion` (`lib/instituciones-server.ts`) lee `classrooms` unidos a `miembros_institucion`; nombra `cursos_institucion` solo en `quitarDocente`. | CG3: «nombra cursos_institucion solo dentro de quitarDocente» y «la coordinación no importa nada de cursos-institucion». El «6 alumnos que comparten dejan igual la vista» del ADR BZ0 §7 no tiene un test propio: lo cubre por construcción que la coordinación no lee `cursos_institucion`. | Que entren los cursos del instituto es otro agregado con su umbral (tanda aparte); que cada docente elija qué grupos entran pide una columna (migración). |
| 6 · Cátedras | No hay. | Ausencia: no existe tabla ni pantalla de cátedras; un programa asignado a un instituto (`programas_compartidos`, 074) lo ven todas sus docentes pero cada curso es de una. | Sin test: es una ausencia (ver 7 para lo que sí se puede fijar). | Es un modelo nuevo (varias docentes sobre una materia, banco compartido): diseño y migración; no se «prende». |
| 7 · Qué se comparte | Nada entre docentes; **un curso tiene un solo docente**. | `cursos_institucion.docente_id` (076): una sola columna, ninguna tabla de docentes por curso. | CG3: la 076 tiene una sola columna `docente*` y ninguna tabla de equipo o cátedra. | Compartir pide una tabla de permisos por curso o programa (migración) y decidir quién edita lo de otro. |
| 8 · Umbral | **5 alumnos**; en los cursos del instituto, además, **≥ 3 respuestas por tema**. | `UMBRAL_DE_ALUMNOS = 5` (`lib/instituciones.ts`); `MIN_ALUMNOS_QUE_COMPARTEN = 5` y `MIN_RESPUESTAS_POR_TEMA = 3` (`lib/cursos-institucion.ts`). El curso chico sale en rango (BJ8), las entregas con tope. | CG3: los tres valores; `lib/instituciones.test.ts`, `lib/instituciones-supresion.test.ts` y `lib/vista-del-curso.test.ts` los ejercitan. | Cambiar la constante: los tests de esos archivos dicen qué cifras esperaban; un umbral más alto deja más oculto en cursos chicos (comunes en institutos). **No mover sin decidirlo.** |
| 9 · Temas flojos por curso | **No** (cambia con CG3): la coordinación ve solo los «temas que más cuestan» de **toda la institución**, calculados con los cursos visibles. | `TEMAS_POR_CURSO_EN_LA_COORDINACION = false` en `lib/instituciones.ts`. Apagada: `armarVistaDeCoordinacion` no trae `temasFlojos` en ningún curso, `vistaDeCoordinacion` no ejecuta la consulta `GROUP BY c.id, ra.topic_name`, y `TablaDeCursos` (`components/institucion/tabla-de-cursos.tsx`) no tiene la columna, ni su celda, ni la fila de total correspondiente, y cuenta 2 datos por curso en vez de 3 (`resumenDeOcultos`). El texto «¿Por qué hay datos en rango?» tiene su variante sin temas (`INSTITUCION.coordinacion.porQueOcultosSinTemas`). | CG3 (`tests/supuestos-institucion.test.ts`, con `sql` simulado: false no consulta, true sí) y `components/institucion/tabla-de-cursos.test.tsx` (con y sin columna). Los tests de comportamiento «como en el corte 2» pasan `true` explícito. | Poner la constante en `true`: todo vuelve a como estaba en el corte 2 (columna, consulta, supresión por rango y el canal temporal residual del punto 12 de ese corte). Nada más que cambiar. |
| 10 · Un docente en dos instituciones | No. | Índice único `idx_miembros_institucion_un_docente_una_institucion` sobre `miembros_institucion(user_id)` (066) y `AND NOT EXISTS (… miembros_institucion WHERE user_id = …)` en `unirseConInvitacion`. | CG3: el índice en el SQL y la condición en la sentencia; `lib/instituciones-server.test.ts` («ya integra otra»). | Quitar el índice (migración) y la condición, y pensar a qué institución pertenece un grupo (`classrooms` no lo dice: se deduce por la docente). |
| 11 · Baja del instituto | Todo sigue siendo del docente y del alumno; cerrar los cursos suelta los consentimientos. | `cerrarCursosDeInstitucion(id)` en `lib/cursos-institucion-server.ts` (transacción: suelta `curso_id`, `compartir_con_profe = FALSE`, cierra); sin camino en la app (runbook), el `DELETE` falla por `RESTRICT` mientras queden materias en cursos (ADR BZ0 §6). | `lib/cursos-institucion-bz2.test.ts` (`cerrarCursosDeInstitucion`) y `tests/consentimiento-de-curso-guardian.test.ts` (toda sentencia que pone `curso_id = NULL` pone `compartir_con_profe = FALSE`). | Una pantalla de baja: usa esa misma función; borrar los datos del alumno sería otra decisión (hoy sus resultados son suyos). |
| 12 · Quitar a un docente | Solo la coordinación, con confirmación; cierra sus cursos y suelta los consentimientos. | `quitarDocente` (`lib/instituciones-server.ts`, `sql.transaction`: suelta materias, cierra cursos, borra la membresía); `puedeQuitar` y `sePuedeQuitarA` (`lib/instituciones.ts`); confirmación en `components/institucion/gestion-de-la-institucion.tsx`. | `lib/instituciones-gestion.test.ts` («quitar a una docente», con la transacción de la 076) y `lib/instituciones.test.ts` (los permisos). | Dejar que el docente se vaya solo: una ruta nueva que llame al mismo cierre; cambiar de coordinación sigue siendo a mano. |
| 13 · Mail de invitación | No hay: el link se copia. | Ausencia: `lib/instituciones-server.ts` y ningún archivo institucional importa `lib/email`; la coordinación copia el link de `crearInvitacion`. | CG3: «ningún archivo de cursos, portal o instituciones importa lib/email ni habla con un servicio de mail». | Mandar el mail pasa por la puerta única de mails y su baja (`lib/email/*`, tipos de mail en 065): tipo nuevo, plantilla y preferencia. |
| 14 · Resumen por mail a la coordinación | No hay. | Ausencia: ningún cron ni plantilla arma un resumen institucional (`app/api/cron/mails-docente` es solo para el docente). | CG3 (el mismo recorrido que la 13). | Un cron nuevo con su tipo de mail y su baja; el contenido saldría de `vistaDeCoordinacion` (solo agregados). |
| 15 · Nombre para la gente | «Instituto» en el portal y los cursos; «institución» en el código y en la coordinación. | `lib/textos.ts`: `INSTITUCION` (coordinación) y `CURSOS_INSTITUTO` (portal y cursos); el código y las rutas dicen `institucion`. | Sin test: es un nombre, y el vocabulario ya lo cuida `tests/avisos-en-textos.test.ts`. | Cambiar las cadenas de `lib/textos.ts` (no hay nada en el código que dependa de la palabra). |

**Qué no cambia:** los umbrales; la supresión de la coordinación (alumnos y entregas: un curso chico no arrastra a los grandes, ver `lib/instituciones-supresion.test.ts`); `/privacidad` y los textos legales (el texto de los cursos del instituto sigue pendiente para Mauro, desde BZ); lo que ve la docente de sus alumnos (ADR BZ0 §8). La vista de la docente se calcula al leer y **no hay registro de quién miró qué** (es un límite que se dice; registrarlo pide una migración).

**Qué hay que decidir y el costo de cada respuesta:** la pregunta 4 (¿hay menores?) y la 9 son las que más cambian el producto: la 4 define si la condición `Superior` sigue siendo una barrera o es solo una elección de programa; la 9 se revierte con una constante, a cambio del canal temporal que el corte 2 reconoció.

## Corte 4 (CI3): la docente sugiere temas al curso (migración 077)

Decisión C51 de la tanda CI. **Va de la docente al curso: no sale ningún dato de alumnos**, y no se escribe nada en las materias de las alumnas. Sigue detrás de `MAESTRIA_INSTITUCIONES=1` y `MAESTRIA_INSTITUCIONES_CURSOS=1` y, además, de la 077 (sin ella no se dibuja nada).

- **Qué es.** En el seguimiento de cada curso, «Sugerir temas para practicar»: hasta 3 temas del programa del curso (`MAX_TEMAS_SUGERIDOS`), elegidos por unidad; se precarga con «Temas para reforzar» si los hay. Vence a los 7 días (`DIAS_DE_LA_SUGERENCIA`): la base guarda solo `sugerida_el` y el vencimiento se calcula al leer. «Cambiar» la pisa, «Quitar» la saca en el momento. Sin texto libre.
- **Qué se guarda.** `cursos_institucion.sugerencia` (`{ temas: [{ id, nombre }] }`) y `sugerida_el`. La docente manda **solo ids del temario**; los nombres los pone el servidor (`resolverTemasSugeridos`): un nombre inventado no entra.
- **Quién la ve.** Todas las alumnas del curso, **compartan o no**: es del curso a la alumna, no de la alumna a la docente. La alumna ve «{docente} sugiere practicar: X · Y.» en su materia, con «Practicar estos temas» (la práctica de siempre con esos temas: `puedeGenerar` decide) y la nota «Tu docente solo ve lo que compartís con la casilla de abajo.». Un tema que no está en su materia se descarta (cruce por nombre normalizado); curso cerrado, sin docente o materia fuera de un curso: sin bloque.
- **Qué no sabe la docente.** Ni cuántas la ven ni quién la practicó: no se cuenta nada, no se guarda «hecha» y el texto lo dice («No vas a saber quién lo practicó: solo ves lo que ya te comparten»). Su fila sigue mostrando solo a quienes comparten.
- **Dónde está fijado.** `tests/vista-del-curso-guardian.test.ts` (CI3): `sugerirAlCurso`, `quitarSugerencia` y `leerParaSugerir` no nombran `teacher_programs`, `autodidacta_resultados` ni `users`; `sugerenciaParaLaMateria` lee solo la materia de quien pregunta y solo columnas de la lista; el texto del consentimiento y `CONSENTIMIENTO_CURSO_VERSION` no cambian.
- **Permisos de la ruta** (`PUT`/`DELETE /api/teacher/institucion/cursos/[id]/sugerencia`): la misma verificación que la vista de la docente, adentro del WHERE (el curso es suyo, está abierto, ella sigue siendo docente del instituto y el programa es de su instituto, Superior y publicado). Otra docente, curso cerrado o inexistente, o las llaves/077 apagadas: el mismo 404; sin docente: 401; 0, más de 3 o un id fuera del temario: 400.
- **Preguntas para Mauro.** ¿También por la campanita? (no se hizo: la tanda lo deja afuera). ¿7 días y 3 temas están bien? (son constantes). ¿El borrador de `/privacidad` de los cursos tiene que mencionarlo?

## Corte 5 (CJ3): «El curso por unidad», con umbral

Decisión C63 de la tanda CJ (revisa C37 y BZ0 §8). Sigue detrás de `MAESTRIA_INSTITUCIONES=1` y `MAESTRIA_INSTITUCIONES_CURSOS=1`; sin migración ni variable nueva.

- **Qué es.** En el seguimiento de cada curso, arriba de «Sugerir temas», una línea por unidad en el orden del programa: «Unidad 2 · Ecuaciones: la practicaron 7 · 4 con algún tema flojo». Las unidades con menos de 5 que la practicaron van juntas, sin números: «Con menos de 5 que la practicaron: Unidad 3, Unidad 4».
- **Qué cuenta.** Solo lo que la docente ya ve con nombre: las filas de quienes comparten (los chips de CG4). «La practicaron» = al menos un tema con nivel en esa unidad; «flojo» = al menos un tema `flojo`. Sin porcentajes, promedios ni «N de M».
- **Umbral.** La sección aparece con 5 o más que comparten (el mismo `MIN_ALUMNOS_QUE_COMPARTEN` de «Temas para reforzar») y cada unidad muestra números con 5 o más que la practicaron. Con 4 que comparten no hay sección. Un conteo de 1 a 4 nunca se dibuja, así que no señala a nadie.
- **Dónde se calcula.** En el cliente (`cursoPorUnidad` en `lib/vista-del-curso.ts`), desde las filas que quedan en pantalla: al «Quitar» se recalcula sin recargar (de 5 a 4, la sección desaparece). Del servidor llegan solo la posición y el título de cada unidad (`VistaDelCurso.unidades`); `leerVistaDelCurso` no suma columnas ni consultas, y `tests/vista-del-curso-guardian.test.ts` no cambia.
- **Quién lo ve.** Solo la docente del curso. No se le muestra a la alumna ni a la coordinación; `leerComoTeVeTuDocente` y `compartir-con-el-docente.tsx` no usan la función. El texto no dice cuántos hay ni cuántos no comparten.
- **Preguntas para Mauro.** ¿Umbral 5 está bien? ¿El borrador de `/privacidad` de los cursos lo tiene que mencionar? (No cambia qué ve de cada alumna.)

## Corte 6 (CW1): el admin invita a las docentes del instituto del portal

Decisiones C173 y C174 de la tanda CW. Sigue detrás de `MAESTRIA_INSTITUCIONES=1` y de la 066; sin la variable, la sección de la ficha no se dibuja y las rutas dan 404. Sin migración ni variable nueva.

- **Por qué.** El instituto del portal (`crearInstitucionDelPortal`) nace sin coordinación y solo la coordinación podía generar links, así que ninguna docente podía sumarse ni armar un curso. El alta con coordinación de BC2 (`POST /api/admin/instituciones`) no tiene pantalla y crea otra institución, sin `slug`.
- **Qué cambia.** La ficha del instituto en `/admin/instituciones/[id]` suma una sección: quiénes lo integran, «Generar link» y las invitaciones sin usar con «Revocar» (con confirmación). Las rutas son `POST /api/admin/instituciones/portal/[id]/invitaciones` y `DELETE …/invitaciones/[invitacionId]`, solo admin (404 al resto, antes de leer nada). Lo que hay en `lib/instituciones-admin-server.ts`.
- **Mismas reglas que la coordinación.** Un solo uso, vence a los 7 días (`venceElDe`) y tope de 20 vigentes **por instituto** (`MAXIMO_DE_INVITACIONES_VIGENTES`). El token sale una sola vez en la respuesta del `POST` y en la base queda su hash; no va a Sentry ni a ningún log. Solo institutos del portal: la sentencia exige `slug IS NOT NULL`. La docente acepta con el mismo link y `unirseConInvitacion`: queda como `docente`.
- **Qué no cambia.** Ninguno de los 15 supuestos. La coordinación sigue sin existir en el instituto del portal y el admin **no la designa** (C174; queda como pregunta para Mauro). **Sin «Quitar»** desde el admin (supuesto 12: solo la coordinación quita). Sin mail (13). El admin **no ve cursos, alumnos ni conteos**: `docentesDelInstituto` lee solo `miembros_institucion` y `users` (nombre y rol), y su test lo fija.
- **Dónde está fijado.** `lib/instituciones-admin-server.test.ts` (7 días, tope por instituto, `slug`, revocar solo sin usar y del instituto, ningún `token_hash` salvo el del `INSERT`, ninguna tabla de cursos ni de resultados) y los tests de las dos rutas (sacar `getAdminViewer()` del `POST` pone en rojo «sin ser admin: 404»).

## Corte 7 (L13.2): las 15 preguntas al día

Decisión C350 de la tanda L13.2. Suma las respuestas de Mauro del 22/12 (`docs/tandas/decisiones-mauro-2026-12-22.md`: E7, E8 y E11), la decisión C334 de la tanda L11 y las C342 a C349. **Ninguna pregunta se da por contestada por lo que Mauro no dijo:** donde falta su respuesta vale el supuesto más estricto en privacidad, y la fila lo dice. Sigue todo detrás de las mismas variables; sin migración ni variable nueva. «CG3» es `tests/supuestos-institucion.test.ts`; el detalle de dónde vive cada supuesto está en la tabla del Corte 3.

| # | Pregunta | Vigente hoy | ¿Contestó Mauro? | Qué lo fija |
|---|---|---|---|---|
| 1 | Quién paga | Nadie paga nada nuevo. El puente del curso a Armar no mira el plan (C334): `POST /api/teacher/institucion/cursos/[id]/materia`; lo que gasta en Armar pasa por los controles de siempre de `generate-quiz`. | No. | CG3 («ninguno toca planes, pagos ni cupos») y `app/api/teacher/institucion/cursos/[id]/materia/route.test.ts` (C334). |
| 2 | Cómo se suman los docentes | Link de un uso que vence a los 7 días; nada por dominio de mail. | No. Supuesto más estricto. E8 fija el texto de la invitación: «Quien administra el instituto en MaestrIA va a ver el conjunto de tus cursos…», sin nombrar a la coordinación (`INSTITUCION.unirse.detalle` en `lib/textos.ts`). | CG3; `components/institucion/aceptar-invitacion.test.tsx` comprueba que el texto se muestra (no hay test de la frase literal). |
| 3 | Quién da de alta un instituto | Solo el admin; en el instituto del portal también es quien invita (Corte 6). | No. Supuesto más estricto. | `lib/instituciones-rutas.test.ts`, `lib/instituciones-admin-server.test.ts`. |
| 4 | Menores | Se asume que hay: cursos solo en programas Superior, sin mails a alumnos. La docente ve **solo** a quien entra con cuenta y acepta compartir; un invitado nunca comparte. | En parte: E7 confirma cuenta y consentimiento. Si hay menores sigue sin contestar: supuesto más estricto. | CG3 (pregunta 4) y `tests/vista-del-curso-guardian.test.ts`. |
| 5 | Qué cursos entran | Para la coordinación, los grupos abiertos de sus docentes, en agregados; los cursos del instituto no. Quien coordina y da clases arma sus propios cursos como cualquier docente, y la alumna acepta un texto propio para ese caso (`CONSENTIMIENTO_CURSO_VERSION_COORDINACION`). | En parte: E11 (quien coordina arma sus cursos; `crearCurso` en `lib/cursos-institucion-server.ts` admite el rol `coordinacion`). El resto, sin contestar: supuesto más estricto. | CG3 (pregunta 5) y `lib/cursos-institucion-coordinacion.test.ts`. |
| 6 | Cátedras | No hay. | No. | Es una ausencia; ver la 7. |
| 7 | Qué se comparte | Nada entre docentes; un curso tiene un solo docente. | No. Supuesto más estricto. | CG3 (la 076 tiene una sola columna de docente). |
| 8 | Umbral | 5 alumnos; en los cursos del instituto, además, 3 respuestas por tema. | No. Supuesto más estricto. | CG3 y `lib/vista-del-curso.test.ts`. |
| 9 | Temas flojos por curso para la coordinación | No (`TEMAS_POR_CURSO_EN_LA_COORDINACION = false`). | No. Supuesto más estricto. | CG3 y `components/institucion/tabla-de-cursos.test.tsx`. |
| 10 | Un docente en dos instituciones | No. | No. | CG3 (índice único y condición del alta). |
| 11 | Baja del instituto | Todo sigue siendo del docente y del alumno; cerrar los cursos suelta los consentimientos. | No. | `lib/cursos-institucion-bz2.test.ts`, `tests/consentimiento-de-curso-guardian.test.ts`. |
| 12 | Quitar a un docente | Solo la coordinación, con confirmación. En un instituto del portal, sin coordinación, hoy no puede nadie (C348). | No. Queda abierta. | `lib/instituciones-gestion.test.ts`. |
| 13 | Mail de invitación | No hay: el link se copia. | No. | CG3 (ningún archivo institucional manda mails). |
| 14 | Avisos y resumen | Sin resumen por mail a la coordinación. Tampoco se avisa a la docente cuando alguien empieza a compartir (C346). | No. Supuesto más estricto. | CG3 (sin mails y guardia de C346). |
| 15 | Nombre para la gente | «Instituto» en el portal y los cursos; «institución» en el código y en la coordinación. | No. (E8 solo fija cómo se nombra a quien administra en la invitación.) | Sin test: es un nombre. |

### Las decisiones de L13.2

| Decisión | Qué dice | Dónde vive | Qué la fija |
|---|---|---|---|
| C342 · La fila sin prácticas | Con algún tema con nivel se ven los chips y «Ver temas» aunque haya 0 prácticas (por ejemplo, tras el diagnóstico); «Todavía no practicó» queda solo con 0 prácticas y sin temas. | La fila de la tabla y la tarjeta en `components/institucion/seguimiento/seguimiento-del-curso.tsx`, y «Así te ve tu docente» en `components/autodidacta/compartir-con-el-docente.tsx`. | `components/institucion/seguimiento/seguimiento-del-curso.test.tsx` y `components/autodidacta/compartir-con-el-docente.test.tsx` (los casos «C342»). |
| C343 · El tramo de actividad | Cuenta solo prácticas: el texto aceptado dice «si practicaste esta semana». El diagnóstico no mueve ni el tramo ni «cuántas prácticas». | `leerVistaDelCurso` y `leerComoTeVeTuDocente` (`lib/cursos-institucion-server.ts`). | CG3: las dos consultas tienen el mismo conteo y el mismo `CASE`, con `FILTER (WHERE r.tipo = 'practica')`. |
| C344 · Armar desde el seguimiento | «Armar una tarea con estos temas», en «Temas para reforzar» y en la sugerencia vigente. La dirección lleva la materia de la docente y hasta 5 nombres de temas, nunca a una alumna (`alumno=`), y no suma lecturas de alumnas. | El botón, en `components/institucion/seguimiento/armar-con-temas.tsx` (lo usan `seguimiento-del-curso.tsx` y `sugerir-al-curso.tsx`). El `href`, en `hrefDeArmarConTemas` (`lib/armar-desde-el-curso.ts`), que usa `linkDeTarea` (`lib/calendario-examenes.ts`). | `lib/armar-desde-el-curso.test.ts` (solo `seccion`, `armar`, `materia` y `temas`); CG3: ni `lib/armar-desde-el-curso.ts` ni `components/institucion` escriben `alumno=` en una URL; `armar-con-temas.test.tsx`, `seguimiento-del-curso.test.tsx` y `sugerir-al-curso.test.tsx`. |
| C345 · Quién ve el botón | Las mismas llaves del puente, para los dos botones; si la lectura falla, no hay botón. | `paraArmar` en `app/(app)/teacher/institucion/seguimiento/page.tsx`, que pregunta a `programaDelCursoParaArmar` (`lib/materia-del-programa-server.ts`). | `app/(app)/teacher/institucion/seguimiento/page.test.tsx` («L13.2 (C345)») y `app/api/teacher/institucion/cursos/[id]/materia/route.test.ts` (el puente). |
| C346 · Sin aviso al compartir | La docente no recibe aviso cuando alguien empieza a compartir: el día del aviso dejaría adivinar quién fue. | Ausencia en `lib/avisos-docente.ts` y `lib/avisos-docente-server.ts`. | CG3: ningún `lib/avisos-docente*.ts` nombra `cursos_institucion`, `compartido_en` ni `curso_id`. |
| C347 · Tareas para las alumnas del curso | **Abierta, para Mauro.** Hoy solo papel o Moodle; no entra en L13.2. | Sin código. | Sin test. |
| C348 · Sacar a una docente de un instituto del portal | **Abierta, para Mauro** (pregunta 12). No entra en L13.2. | Sin código. | Sin test. |
| C349 · Conteos de la ficha del admin | No se tocan: cursos, sumadas y «comparten» van exactos, por docente y sin nombres de alumnas. Si pasan a «menos de 5» sigue para revisar con Mauro. | `cursosDeLasDocentes` (`lib/instituciones-admin-server.ts`) y `app/admin/instituciones/[id]/page.tsx`. | `lib/instituciones-admin-server.test.ts`. |
