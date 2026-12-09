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
