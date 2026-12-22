# Tanda COM, plan del consejo: lo comercial del alumno del instituto (COM3 a COM8) (22/12)

Sigue a [tanda-com-2026-12-22-plan.md](tanda-com-2026-12-22-plan.md) (COM1 y COM2, C258–C272) y usa su formato. Va en la misma rama, `tanda-com/integracion`. Las decisiones de Mauro del 21/12 están en [tanda-com-2026-12-21.md](tanda-com-2026-12-21.md) y **mandan** sobre todo lo que sigue. El consejo convierte COM3 a COM8 en ítems chicos y decide lo reversible (C273–C297). El modelo de acceso (piloto, descuento, calendario, pases y básico) está en el ADR [com3-com5-acceso-del-alumno-del-instituto.md](../decisiones/com3-com5-acceso-del-alumno-del-instituto.md).

**Origen**
- **Mauro, 21/12:** el instituto no paga en 2027 y pagan los alumnos. El piloto es gratis para todos hasta las mesas de marzo de 2027. Después hay un básico gratis (el diagnóstico y 4 prácticas del banco por materia y por mes) y tres pases con el 40 % de beneficio. Los montos van en variables.
- **Lo que encontró el consejo al leer el código** (verificado en `1c687fe2`):
  - **Hoy el piloto no es gratis para todos.** El invitado del portal practica sin límite (`lib/autodidacta-server.ts:270`, `portal ? SIN_LIMITE`). Pero la alumna que entra con Google, o que se une por BS0b, pasa a ser una cuenta y le tocan las reglas de «Me preparo solo»: 2 diagnósticos y 2 prácticas (`GRATIS`, `lib/autodidacta.ts:308`), y después el 402 «Ya usaste lo gratis de esta materia» (`app/api/generate-quiz/route.ts:160-161`, `lib/textos.ts:3293`). Fue una decisión de BV4 (`app/api/i/[slug]/materias/route.ts:17-20`: «el portal no es una puerta para saltearlas»), y el 21/12 la da vuelta. Por eso **COM4a es P0**, como COM1: va antes de que salgan los links.
  - **El portal no tiene fechas.** La materia del portal se crea sin fecha de examen (`app/api/i/[slug]/materias/route.ts:42`), el invitado no la puede cambiar (el `PATCH` sigue en 401, ADR bv0, «Ajustes» 2) y no hay ningún calendario de mesas en la base (`instituciones` tiene solo `slug`, `descripcion`, `portal_activo` y `carreras`, `scripts/074-portal-institucion.sql`). «Una materia por mesa», «todas las de esta mesa», «cuatrimestral» y «después de la fecha del examen» necesitan esas fechas. Las fechas son de Mauro; el lugar para cargarlas lo pone COM4b.
  - **«¿Cómo te fue?» no guarda la respuesta.** «Aprobé» archiva la materia; «No aprobé» y «Todavía no rendí» solo piden la fecha nueva (`components/autodidacta/como-te-fue.tsx:33-47` y `:59-63`). Lo único que se lee después es `archivada` (`lib/progreso-compartido.ts:160`). No hay de dónde sacar «aprobados».
  - **El email del pedido se borra al publicar.** DA1 (C223) saca `email`, `nombre` e `invitadoId` de la marca en el mismo `UPDATE` que publica (`lib/programas-compartidos-server.ts:244-253`), y dejó escrito «si quiere avisarle al alumno, el email tiene que vivir hasta el aviso» ([tanda-da](tanda-da-2026-12-21.md), C223). Hoy el formulario solo dice «Solo para avisarte cuando esté lista» (`lib/textos.ts:3561`), sin una casilla.

**El debate, resumido**
- **Producto** quería el porcentaje como un campo de cada instituto (perdió, C273), sumar el descuento a los códigos (perdió, C275), canjear con un código del 100 % cualquier pase (perdió, C282) y los comentarios libres en el informe (perdió, C292). Ganó que el piloto sea gratis también para las cuentas (C276) y el calendario editable en el admin (C277).
- **Ux** pidió que la alumna no tenga que hacer cuentas: la fecha límite de cada pase escrita en el pase, el mes calendario para el tope («se renueva el 1.º») y «Aprobé» sin archivar en el portal. Ganó las tres (C280, C285, C290). Perdió pagar sin entrar con Google (C284).
- **Ingeniería** pidió no tocar los `CHECK` de la 039 y la 038 (ganó, C279), pases por persona e instituto en una tabla propia (ganó, C278) y una página imprimible en lugar de una librería de PDF (ganó, C291). Perdió «sin la variable del piloto, como hoy» (C276) y los 30 días corridos (C285).
- **Riesgo** exigió que el descuento y el piloto salgan de la materia en el servidor y nunca del navegador (ganó, C274), el email del pedido en una tabla propia que se vacía al mandar (ganó, C294), la casilla de consentimiento sin tildar y nada para los pedidos viejos (ganó, C295) y todo detrás de variables apagadas (ganó, C296). Perdió las fechas en variables (C277), excluir el efectivo de Mercado Pago (C283) y no abrirle al invitado un camino más (C289).

## Reglas

- Las de COM1 y COM2 siguen: una rama por ítem, `tanda-com/<ítem>`, que sale de `tanda-com/integracion`. Los programadores no levantan servidores ni corren e2e; el lead corre los e2e contra :3000 con `npm run dev:staging`, de a un Playwright por vez. Como mucho, 3 programadores a la vez (la máquina es compartida con el equipo B).
- **Las PR contra la integración no tienen CI:** antes de cada merge, `npm test` completo, `npm run build` y `tsc` en local.
- La siembra lleva el prefijo `stg-com<n>-` (`stg-com3-`, `stg-com4-`…) y se limpia al final. `scripts/qa/limpiar-staging.ts` aprende los prefijos nuevos en el primer ítem que los use. Los datos son siempre ficticios, con el Instituto Demo de staging.
- **Migraciones: la 081, la 082 y la 083**, aditivas e idempotentes, con válvula, **solo en staging**. Las corre el lead en staging; en producción, Mauro, en orden y después de la 075 a la 080. Ninguna lleva `DROP` de una tabla o una columna. La 083 amplía el `CHECK` de `mails_enviados.tipo` con el molde sin hueco de la 065 (`NOT VALID`, después se valida). Cada número queda fijo desde ahora para que los ítems puedan ir en paralelo.
- **Precios y montos, solo en variables de entorno.** Ningún monto en el código, en los tests ni en las fixtures: los tests usan montos inventados (por ejemplo 1000 y 25 %), no los de Mauro. Los de Mauro van solo en este documento como ejemplo.
- **Todas las variables nuevas quedan apagadas o vacías por defecto.** Sin la variable del precio, el pase no se ofrece (como `precioPase`, `lib/planes.ts:105`). La lista está abajo, en «Variables».
- **IA: USD 0.** Ningún ítem de COM3 a COM8 llama a un modelo. Si un test o un e2e terminara llamando a uno, está mal.
- **Nada corre solo en producción**: ni las migraciones, ni las variables, ni un mail.
- **Mercado Pago:** sin credenciales `TEST-` en staging (BQ1 sigue bloqueado). Los e2e llegan hasta el resumen del pago y nunca abren Checkout Pro. El cobro y el webhook se prueban con `fetch` simulado, como en BQ2.
- **Sin textos legales.** Los textos nuevos de interfaz van como **Borrador (COM<n>)** en `lib/textos.ts`, como `PEDIDO_LISTO`. Los dos textos que ya escribió Mauro el 21/12 («Beneficio para estudiantes de tu instituto: 40 % off» y los nombres de los tres pases) van marcados «texto de Mauro (21/12)», con el número de la variable.
- **Lo del equipo B no se toca** ([equipo-b-2026-12-22.md](equipo-b-2026-12-22.md)). Todo lo de esta tanda está en el terreno de A: `lib/pagos*`, `lib/mercadopago*`, `lib/planes*`, `lib/autodidacta*`, `app/(app)/autodidacta/**`, `app/(portal)/**`, `app/api/i/**`, `app/admin/instituciones/**`, `app/api/admin/instituciones/**`, `lib/portal-*`, `lib/programas-compartidos*`. `lib/email/*` y `lib/pedido-de-materia*` no están en la lista de B; COM8 los toca solo para sumar un tipo.
- El banner del demo no se toca.

## Variables

| Variable | Ítem | Sin ella | Ejemplo para Mauro (solo en los docs) |
|---|---|---|---|
| `MAESTRIA_DESCUENTO_INSTITUTO_PCT` | COM3 | sin descuento ni texto del beneficio | `40` |
| `MAESTRIA_PILOTO_GRATIS_HASTA` | COM4a | **el piloto sigue**: las materias del instituto son gratis para todos (C276) | `2027-03-12`, el último día de las mesas de marzo |
| `MAESTRIA_PRECIO_PASE_MESA_MATERIA` | COM4c | ese pase no se ofrece | `8000` (con el 40 %: 4.800) |
| `MAESTRIA_PRECIO_PASE_MESA_TODAS` | COM4c | ese pase no se ofrece | `14000` (con el 40 %: 8.400) |
| `MAESTRIA_PRECIO_PASE_CUATRIMESTRAL` | COM4c | ese pase no se ofrece | `20000` (con el 40 %: 12.000) |
| `MAESTRIA_BASICO_TOPE` | COM5 | sin tope: el básico no se corta | `1`, cuando termine el piloto |
| `MAESTRIA_BASICO_DIAGNOSTICOS_POR_MES` | COM5 | 1, el número de Mauro del 21/12 | `1` |
| `MAESTRIA_BASICO_PRACTICAS_POR_MES` | COM5 | 4, el número de Mauro del 21/12 | `4` |
| `MAESTRIA_AVISO_MATERIA_PUBLICADA` | COM8 | no sale ningún aviso | `1`, cuando apruebes el texto |

Los montos con el 40 % salen de `precioConDescuento` (`lib/codigos-descuento.ts:90`), que redondea a $100: con los de ejemplo dan exactos. `MERCADOPAGO_ACCESS_TOKEN`, `MAESTRIA_MAILS_ACTIVOS`, `AUTH_RESEND_KEY` y `ADMIN_EMAILS` ya existen y no cambian.

---

## COM3 · Descuento automático del instituto

**Problema** (verificado):
- El único descuento que existe es el del código que escribe la alumna: `validar` (`lib/pagos-server.ts:55-67`) y `armarCobro` (`lib/pagos.ts:84-92`), que aplica `codigo.porcentaje` con `precioConDescuento`. No hay nada que sepa que la materia es de un instituto.
- La materia del portal es una materia personal con `programa_compartido_id`, y el programa tiene `institucion_id` (074). `portalDeLaMateria` (`lib/portal-institucion-server.ts:117-134`) ya hace el `JOIN` hasta el instituto con `portal_activo`, pero devuelve null para cualquiera con la variable global apagada y solo lo usa el invitado.
- El 21/12 pide «un campo del instituto (o variable), no un literal. Sin migración si alcanza con el `jsonb` que ya existe». El único `jsonb` de `instituciones` es `carreras`, una lista de nombres (`lib/portal-institucion.ts:39`, `normalizarCarreras`): guardar ahí un porcentaje rompe su forma.

**Decisión** (C273, C274, C275).
- **Una variable global**, `MAESTRIA_DESCUENTO_INSTITUTO_PCT`: un entero de 1 a 99. Con 0, con 100 o más, vacía o con letras, no hay descuento. El 100 % queda afuera porque abriría el canje (BI4) sin un código que lo limite.
- **A quién:** a quien paga el pase de una materia **del instituto**, que es una materia personal suya cuyo programa compartido tiene un instituto con `portal_activo = TRUE`. Lo decide el servidor con el id de la materia del pedido (`pedido.materia`, que ya valida `pagadorDelPedido`), con una función nueva, `institutoDeLaMateria(userId, materiaId)`, en `lib/portal-institucion-server.ts`. Nada del cuerpo del pedido entra a la decisión (C274). La alumna que llega por `/preparar?programa=<slug>` con un programa asignado al instituto también lo tiene, porque su materia es del instituto.
- **El descuento y el código no se suman:** gana el mayor (C275). Si gana el código, se ve el código como hoy; si gana el instituto, se ve el beneficio y el código queda «no hace falta: tu beneficio es mayor». El código no se gasta si no se aplica.
- **Lo que guarda el pago:** `detalle.descuentoInstituto = <pct>` y `codigo_id` nulo cuando gana el instituto. `monto_lista` es la lista; `monto`, lo cobrado.
- **El texto** es de Mauro: «Beneficio para estudiantes de tu instituto: {n} % off», con el número de la variable. Va en el resumen del pago y en la caja de los pases (COM4d), con el precio de lista tachado y el precio con el beneficio.
- Es puro donde se puede: `descuentoDelInstituto(env)` y `mejorDescuento({ instituto, codigo })` en `lib/pagos.ts`.

**Archivos:**
- `lib/pagos.ts` y `lib/pagos.test.ts`: las dos funciones puras y `armarCobro(p, codigo, env, { descuentoInstituto })`;
- `lib/pagos-server.ts` y `lib/pagos-canje.test.ts` (o un `lib/pagos-server.com3.test.ts` nuevo): `resumenDelPago` e `iniciarCheckout` resuelven el instituto y lo aplican;
- `lib/portal-institucion-server.ts` y su test: `institutoDeLaMateria`, con su válvula (sin la 071 o la 074, null);
- `components/pagos/resumen-de-pago.tsx` y su test: la línea del beneficio;
- `lib/textos.ts`: `PAGAR.beneficioDelInstituto(n)` (texto de Mauro) y `PAGAR.codigoNoHaceFalta` (Borrador COM3).

**Aceptación** (los tests 1 a 4 dan rojo sin el arreglo):
1. `descuentoDelInstituto({ MAESTRIA_DESCUENTO_INSTITUTO_PCT: '25' })` da 25; con `''`, `'0'`, `'100'`, `'abc'` y `'25.5'` da null.
2. Con la variable en 25 y una lista inventada de 1000, el cobro de una materia del instituto da `montoLista: 1000`, `monto: 800`. Con un código del 30 % gana el código (700); con uno del 10 % gana el instituto (800) y el código no se registra como usado (`registrarUso` espiado, ninguna llamada).
3. Con la misma lista, una materia personal que **no** es del instituto, o del instituto con `portal_activo = FALSE`, da 1000.
4. Un cuerpo que trae `descuento: 99`, `institucion: 1` o `porcentaje: 100` no cambia nada: un test con el cuerpo inventado.
5. La fila de `pagos` lleva `detalle.descuentoInstituto` y `codigo_id` nulo cuando gana el instituto.
6. Un test de fuente: `lib/pagos*.ts` no tiene ningún número de 4 o más cifras fuera de los ids y las fechas, y ningún `40` como porcentaje.
7. `tests/` completo en verde.

**e2e:** lo cubre `com4d-pases-del-instituto` (COM4d), porque el beneficio se ve en la caja de los pases. Mientras COM4d no esté, COM3 corre `bo2-menores-solos` y `br2-entrar-por-el-link` para ver que el pase de siempre no cambió.

**Migraciones:** ninguna. **Variables:** `MAESTRIA_DESCUENTO_INSTITUTO_PCT`. **Textos:** el del beneficio (de Mauro) y uno Borrador. **De Mauro:** el porcentaje.

---

## COM4 · Los tres pases del alumno

### COM4a · El piloto es gratis también para las cuentas (P0, antes de los links) (C276)

**Problema** (verificado): ver «Origen». Una cuenta con una materia del instituto tiene `GRATIS` (2 y 2) y después el 402 (`lib/autodidacta-server.ts:301-313`, `accesoConUsos`, y `:324-344`, `accesoParaGenerar`). Lo mismo pasa con el TP (`app/api/autodidacta/[id]/trabajo-practico/route.ts:55`). El invitado, en cambio, tiene `SIN_LIMITE` (`:270`).

**Decisión.**
- `pilotoVigente(env, hoy)`, pura, en `lib/autodidacta.ts`: es true si `MAESTRIA_PILOTO_GRATIS_HASTA` falta, no es una fecha `AAAA-MM-DD` real, o si el día argentino de hoy es ese día o anterior. **Sin la variable, el piloto sigue** (C276): lo que Mauro decidió es «gratis hasta las mesas de marzo», y cobrar por una variable que se olvidó es peor que no cobrar. Una fecha que no se entiende se avisa a Sentry una vez por arranque.
- En `accesoConUsos` y en `leerMateriaPersonal`, para **una cuenta** con una materia del instituto (la misma condición de COM3, con `institutoDeLaMateria`) y con el piloto vigente: `SIN_LIMITE`. El simulacro, que en el portal es del pase, también: durante el piloto la cuenta lo tiene, porque «todo gratis».
- El pase de siempre **no se ofrece** en la materia del instituto mientras dure el piloto: no hay nada que comprar. La caja del pase (`app/(app)/autodidacta/[id]/page.tsx:350-360`) no se dibuja.
- El invitado no cambia: sigue con `SIN_LIMITE` y sin simulacro (BV5).
- Después del piloto, la materia del instituto sigue lo que digan COM4c y COM5. Mientras no estén, sigue como hoy.
- **Ningún texto nuevo.** La cuenta deja de ver el cartel de lo gratis que queda: es lo mismo que ve hoy quien tiene el pase.

**Archivos:**
- `lib/autodidacta.ts` y `lib/autodidacta.test.ts`: `pilotoVigente`;
- `lib/autodidacta-server.ts` y un test nuevo, `lib/autodidacta-server.com4a.test.ts`;
- `lib/portal-institucion-server.ts`: `institutoDeLaMateria`, si COM3 todavía no la integró (la primera rama que llegue la crea; la otra hace el merge);
- `app/api/i/[slug]/materias/route.ts`: solo el comentario de `:17-20`, que hoy dice lo contrario;
- `app/(app)/autodidacta/[id]/page.tsx` y su test, solo para no dibujar la caja del pase con el piloto;
- `docs/decisiones/bv0-portal-institucion.md`: una línea en «Ajustes» que dice que el 21/12 da vuelta la regla de BV4 para las cuentas.

**Aceptación** (los tests 1 a 3 dan rojo sin el arreglo):
1. `pilotoVigente({}, hoy)` da true; con `'2027-03-12'` da true el 12/3/2027 a las 23:59 de Argentina y false el 13/3 a las 00:01; con `'2027-02-30'` y con `'mañana'` da true.
2. Una cuenta con una materia del instituto, con 2 prácticas y 2 diagnósticos ya usados, recibe del `accesoParaGenerar` un acceso sin límite durante el piloto; `generate-quiz` no da 402. Con la variable en una fecha pasada, da el 402 de hoy.
3. Lo mismo para el TP (`trabajo-practico`) y para el simulacro de la cuenta.
4. Una cuenta con una materia que **no** es del instituto sigue con `GRATIS` y el 402, con y sin piloto.
5. Con la 074 faltando (`esFaltaDeMigracion` simulado), todo sigue como hoy y nada lanza.
6. La caja del pase no aparece en la materia del instituto con el piloto, y sí en una materia propia.
7. `tests/` completo en verde.

**e2e:** uno nuevo, `e2e/com4a-piloto-gratis.spec.ts`, a 390, con una cuenta ficticia `stg-com4a-1` de `/sign-in/dev` que tiene una materia de Probabilidad del Instituto Demo (sembrada con `crearMateriaDelPrograma`, sin IA) y 2 usos de práctica cargados a mano en `autodidacta_usos`:
- la materia no muestra la caja del pase;
- `POST /api/generate-quiz` con `autodidactaTipo: 'practica'` no da 402. Para que no gaste IA, el servidor corre con `MAESTRIA_BANCO_DEL_PROGRAMA=1` y la siembra de COM2d, así la práctica sale del banco;
- la IA en 0, y `ai_usage_log` sin filas de esa cuenta.

Además corren `bv-portal`, `cz1-compu-compartida` y `bo2-menores-solos`.

**Migraciones:** ninguna. **Variables:** `MAESTRIA_PILOTO_GRATIS_HASTA`. **Textos:** ninguno. **De Mauro:** la fecha de fin del piloto.

### COM4b · El calendario del instituto y la 081 (C277, C278)

**Problema** (verificado): no hay fechas de mesa ni de cuatrimestre en ningún lado (ver «Origen»). Las necesitan los pases (COM4c), el «¿Cómo te fue?» del portal (COM6b) y la ventana del informe (COM7).

**Decisión.** La migración **081**, aditiva e idempotente, con dos cosas:
- `ALTER TABLE instituciones ADD COLUMN IF NOT EXISTS calendario JSONB NOT NULL DEFAULT '[]'::jsonb`: una lista de turnos `{ tipo: 'mesa' | 'cuatrimestre', nombre, desde: 'AAAA-MM-DD', hasta: 'AAAA-MM-DD' }`. Es un `jsonb` y no una tabla porque son pocas filas, se editan juntas y no se las referencia por id: el pase guarda su fecha al cobrar (C280).
- `CREATE TABLE IF NOT EXISTS pases_del_instituto`, para los pases de todas las materias (COM4c):
  ```sql
  id             SERIAL      PRIMARY KEY,
  user_id        TEXT        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  institucion_id INTEGER     NOT NULL REFERENCES instituciones(id) ON DELETE CASCADE,
  alcance        TEXT        NOT NULL CHECK (alcance IN ('mesa_todas', 'cuatrimestral')),
  turno          TEXT        NOT NULL,              -- el nombre del turno, como estaba al cobrar
  hasta          DATE        NOT NULL,
  pago_id        INTEGER     NULL UNIQUE REFERENCES pagos(id) ON DELETE SET NULL,
  creado_el      TIMESTAMPTZ NOT NULL DEFAULT NOW()
  ```
  con un índice por `(user_id, institucion_id, hasta)`. Sin datos personales nuevos: es como `pase_hasta`, pero de la persona y no de una materia.
- **La válvula:** `tieneLa081()` en `lib/instituciones-calendario-server.ts`, con `esFaltaDeMigracion`. Sin la 081, el calendario es `[]` y no hay pases del instituto.
- **Pura**, en `lib/instituciones-calendario.ts`: `calendarioValido(entrada)` (fechas reales, `desde ≤ hasta`, nombre de 2 a 60, a lo sumo 12 turnos, sin dos turnos del mismo tipo que se pisen), `turnoVigenteOProximo(calendario, tipo, hoy)` (el turno de ese tipo que contiene hoy o, si no, el más cercano que viene) y `ultimoTurnoTerminado(calendario, 'mesa', hoy)` (para COM6b).
- **En `/admin/instituciones/[id]`**, una sección nueva, «Calendario», con la lista de turnos, agregar, editar y quitar, y «Guardar». La API es `PATCH /api/admin/instituciones/portal/[id]` con `{ calendario }`, solo admin, como los otros datos del instituto. Con el calendario vacío se ve un aviso: «Sin calendario, los pases del instituto no se ofrecen».
- Los textos del admin van como `ADMIN_INSTITUCIONES.calendario`, Borrador (COM4b).

**Archivos:**
- `scripts/081-calendario-y-pases-del-instituto.sql` y `scripts/run-migration-081.ts`, con el molde de la 080 y `db-target`;
- `lib/instituciones-calendario.ts` y `lib/instituciones-calendario-server.ts`, con sus tests;
- `lib/portal-institucion-server.ts`: `obtenerInstitucion` y `editarInstitucion` leen y guardan el calendario (con la válvula);
- `app/api/admin/instituciones/portal/[id]/route.ts` y su test;
- `components/admin/instituciones/calendario-del-instituto.tsx` y su test; `app/admin/instituciones/[id]/page.tsx` y su test;
- `lib/textos.ts`, solo el bloque nuevo; `tests/sistema-de-diseno.test.ts`, si exige listar el componente;
- `tests/migrations.test.ts`, solo si hace falta listarla;
- `scripts/qa/limpiar-staging.ts`, para los pases `stg-com4-`.

**Aceptación** (rojo sin el arreglo):
1. `tests/migrations.test.ts` acepta la 081. Un test lee el SQL y exige `IF NOT EXISTS` en todo y ningún `DROP`.
2. `calendarioValido` rechaza `2027-02-30`, `desde > hasta`, dos mesas que se pisan y 13 turnos, y acepta una mesa y un cuatrimestre que se pisan (son de tipos distintos).
3. `turnoVigenteOProximo(cal, 'mesa', 2027-03-01)` da la mesa de febrero y marzo si la contiene; el 13/3 da la de julio; sin ninguna que venga, null.
4. Con `esFaltaDeMigracion` simulado, `obtenerInstitucion` devuelve `calendario: []`, la sección muestra «Falta correr la migración 081» y el `PATCH` da 409 sin escribir.
5. La API da 403 si no sos admin y 400 con un calendario que no pasa `calendarioValido`.
6. `tests/sistema-de-diseno.test.ts`: tokens y Framer Motion con `useReducedMotion`, sin literales.

**e2e:** uno nuevo, `e2e/com4b-calendario-en-admin.spec.ts`, con el admin ficticio de `/sign-in/dev`, a 1280 y a 390: carga una mesa y un cuatrimestre ficticios al Instituto Demo, guarda, recarga y los ve; una fecha imposible muestra el error al lado del campo; axe sin *serious* ni *critical*; al final, el calendario vuelve a como estaba. La IA en 0.

**Migraciones:** la 081 (solo staging). **Variables:** ninguna. **Textos:** los del admin, Borrador. **De Mauro:** las fechas reales de las mesas y los cuatrimestres del instituto, que carga él en `/admin/instituciones` (nunca van al repo), y correr la 081 en producción.

### COM4c · Los tres pases: el precio, el cobro y la acreditación (C278–C284)

**Problema** (verificado):
- Hay un solo pase de alumno: `plan = 'pase_alumno'`, `forma = 'pase'`, `cantidad = 1`, con una materia (`lib/pagos.ts:53-58`), con el precio de `MAESTRIA_PRECIO_PASE_ALUMNO` (`:70-72`) y que vale hasta el examen + 7 (`paseHastaPara`, `lib/autodidacta.ts:312-316`; `acreditarPase`, `lib/autodidacta-server.ts:375-396`).
- El `CHECK` de `pagos.plan` (`scripts/039-pagos.sql:36`) solo acepta `particular`, `aula` y `pase_alumno`, y el de `codigos_descuento.aplica` (`scripts/038-codigos-de-descuento.sql:35`) lo mismo más `todos`. Sumar un valor obligaría a borrar el `CHECK` y crear otro.
- El webhook acredita el pase en `acreditarDesdePago` (`lib/pagos-server.ts:412-417`).
- La mayoría de edad al pagar ya existe (BO2): sin `declaroAdulto`, `iniciarCheckout` da `T.declaracionFalta` (`lib/pagos-server.ts:144`), con el texto `PAGAR.declaracionAdulto` (`lib/textos.ts`, bloque `PAGAR`), que espera la aprobación de Mauro junto con `docs/legal/menores-me-preparo-solo-borrador.md`.
- `pagadorDelPedido` exige una cuenta: un invitado no puede pagar.

**Decisión.**
- **Tres alcances** sobre el mismo `plan = 'pase_alumno'` (C279): `leerPedido` acepta un `alcance` opcional, `'mesa_materia' | 'mesa_todas' | 'cuatrimestral'`. Sin `alcance`, es el pase de siempre. Los tres llevan `materia`, que es la materia desde donde se compra: con ella el servidor sabe el instituto. Los códigos con `aplica = 'pase_alumno'` o `'todos'` valen para los tres.
- **Precios**, en `lib/pases-del-instituto.ts` (puro): `precioDelPase(alcance, env)` lee `MAESTRIA_PRECIO_PASE_MESA_MATERIA`, `_MESA_TODAS` y `_CUATRIMESTRAL` con `montoDe` (`lib/planes.ts:89`). Sin la variable, null, y el pase no se ofrece.
- **Qué se ofrece**, `ofertasDelInstituto({ env, calendario, hoy, piloto, paseVigente })`: nada durante el piloto (COM4a); después, cada alcance que tenga precio **y** turno (`turnoVigenteOProximo`: la mesa para los dos de mesa, el cuatrimestre para el cuatrimestral). Cada oferta lleva `{ alcance, montoLista, monto, hasta, turno }`, con el descuento de COM3.
- **La fecha límite se fija al cobrar** (C280): `iniciarCheckout` escribe en `detalle` `alcance`, `turno` y `hasta`, y el webhook acredita con ese `hasta`. Si Mauro cambia el calendario después, el pase pagado no se acorta.
- **La acreditación** (C278):
  - `mesa_materia`: `acreditarPaseHasta(userId, materiaId, hasta)` en `lib/autodidacta-server.ts`, con el mismo `GREATEST` de `acreditarPase` (un pase más largo no se acorta) y `pase_corrido_el = NULL`;
  - `mesa_todas` y `cuatrimestral`: una fila en `pases_del_instituto` (081), idempotente por `pago_id`. Vale para **todas** las materias de esa persona en ese instituto, también las que empiece después.
- **El acceso:** `accesoConUsos` mira también `pases_del_instituto`. Con uno vigente para el instituto de la materia, el acceso es el del pase (`pase: hasta`). `paseVigenteDeLaCuenta` de `generate-quiz` (`app/api/generate-quiz/route.ts:149` y `:164`) sale de ese mismo acceso, así que la práctica con el pase del instituto sigue generando personalizada (COM2d, C265) sin tocar la ruta.
- **En la materia del instituto, los tres reemplazan al pase de siempre** (C281). El de siempre sigue para todas las demás materias de «Me preparo solo».
- **El canje con un código del 100 %** (BI4) vale solo para `mesa_materia` (C282). Para los dos de todas las materias, un código del 100 % da `T.canje.noSePuedeCanjear`. Un canje «por persona y por código» se apoya en la materia (`canjesAnteriores`, `lib/pagos-server.ts:192-199`), y no hay materia en un pase de todas.
- **La mayoría de edad**, la de BO2, sin cambios: los tres alcances la piden.
- **El invitado paga entrando con Google** (C284): la caja de los pases le dice que entre con su cuenta, y el traspaso de hoy (más el de COM2e) se lleva lo que practicó.
- **Los medios de pago de Mercado Pago, anotados** (C283):
  - **Cómo está hoy:** la preferencia de Checkout Pro (`lib/mercadopago.ts:43-56`) no manda `payment_methods`: no excluye ningún medio ni limita las cuotas. Se ofrece todo lo que tenga habilitado la cuenta de Mercado Pago de Mauro.
  - **Lo que dice la documentación pública de Checkout Pro para Argentina:** acepta tarjeta de crédito y de débito, **dinero en cuenta de Mercado Pago**, **Cuotas sin Tarjeta** (Mercado Crédito) y **efectivo en Rapipago y Pago Fácil**. Además se puede **pagar sin cuenta de Mercado Pago**, como invitado. Las exclusiones se piden en la preferencia (`payment_methods.excluded_payment_types`, que en la API nueva de órdenes se llama `not_allowed_types`; `account_money` se puede excluir) y las cuotas se limitan con `installments` (`max_installments` en la nueva).
  - **Lo que pasa con cada uno en nuestro código:** la tarjeta y el dinero en cuenta se aprueban en el momento. **El efectivo queda `pending`** hasta que la persona paga en el local. `estadoDelPago` (`lib/pagos.ts:134-139`) lo deja «pendiente», `/precios/gracias` dice «Tu pago está en proceso» (`PAGAR.gracias.pendiente`) y el pase se acredita solo con el webhook del `approved`, uno o dos días después. Con cuotas, `transaction_amount` debería seguir siendo el precio del pase y el interés aparte, pero eso **no se pudo comprobar** sin las credenciales `TEST-`: si no fuera así, `motivoParaRevisar` (`lib/pagos-server.ts:347-352`) lo dejaría «para revisar» en lugar de acreditarlo.
  - **Decisión:** no se excluye nada. Para una alumna sin tarjeta, el dinero en cuenta y el efectivo son justamente la puerta. Riesgo quería sacar el efectivo, porque un pago en efectivo hecho tarde llega cuando la mesa ya pasó; se resuelve con el texto de COM4d y no excluyendo.
  - **Lo que queda para BQ1:** con las credenciales `TEST-`, un pago con dinero en cuenta, uno en efectivo (pendiente y después aprobado) y uno en 3 cuotas, mirando qué `transaction_amount` llega.

**Archivos:**
- `lib/pases-del-instituto.ts` y su test (puro);
- `lib/pagos.ts` y `lib/pagos.test.ts`: `leerPedido` con `alcance`, `precioDeLista` y la descripción («Pase · todas mis materias de esta mesa · hasta el 12/3/2027»);
- `lib/pagos-server.ts` y un test nuevo, `lib/pagos-server.com4c.test.ts`: el `detalle`, la acreditación por alcance y el canje solo de una materia;
- `lib/autodidacta-server.ts` y su test: `acreditarPaseHasta` y el acceso con `pases_del_instituto`, con la válvula de la 081;
- `lib/instituciones-calendario-server.ts`: leer el calendario del instituto de una materia;
- `app/api/pagos/checkout/route.ts` y su test, solo si hace falta pasar el `alcance`;
- `lib/textos.ts`: `PASES_DEL_INSTITUTO.nombres` (los nombres de Mauro) y las descripciones, Borrador (COM4c).

**Aceptación** (los tests 1 a 6 dan rojo sin el arreglo):
1. `leerPedido({ plan: 'pase_alumno', forma: 'pase', materia: 7, alcance: 'mesa_todas' })` da el pedido con ese alcance; con `alcance: 'anual'` da null; sin `alcance`, el pedido de hoy.
2. Con montos inventados en las tres variables y un calendario ficticio, `ofertasDelInstituto` da los tres con su `hasta`; sin la variable del cuatrimestral, dos; sin cuatrimestre en el calendario, dos; con el piloto, ninguno; con un pase vigente, ninguno.
3. `iniciarCheckout` con `mesa_todas` escribe `detalle.alcance`, `detalle.turno` y `detalle.hasta`, y sin `declaroAdulto` da `T.declaracionFalta` en los tres alcances.
4. El webhook aprobado (`fetch` simulado, como en BQ2) acredita:
   - `mesa_materia`: `pase_hasta` de la materia en el `hasta` del detalle, y no lo acorta si ya era más largo;
   - `mesa_todas`: una fila en `pases_del_instituto`, una sola aunque el webhook llegue dos veces.
5. Con esa fila, otra materia del mismo instituto (creada después del pago) tiene acceso de pase; una de otro instituto, no.
6. Un código del 100 % canjea `mesa_materia` y da `noSePuedeCanjear` en `mesa_todas` y en `cuatrimestral`.
7. Un pago en efectivo que llega `pending` queda «pendiente» sin acreditar, y el `approved` posterior lo acredita (el caso de BQ2, con el alcance nuevo).
8. Sin la 081, `mesa_todas` y `cuatrimestral` no se ofrecen y un pedido con ese alcance da `T.pedidoInvalido`; `mesa_materia` sigue andando.
9. Un test de fuente: `lib/mercadopago.ts` sigue sin `payment_methods` (que se note si alguien lo cambia sin decidirlo).
10. `tests/` completo en verde.

**e2e:** no lleva uno propio: el pago real pide Mercado Pago `TEST-` (BQ1). Lo de la pantalla es de COM4d.

**Migraciones:** usa la 081 de COM4b. **Variables:** los tres precios. **Textos:** los nombres de los pases (de Mauro) y sus descripciones, Borrador. **De Mauro:** los montos, la fecha de fin del piloto, las credenciales `TEST-` (BQ1) y las de producción, y si el cuatrimestral debe cubrir también la mesa que viene después del cuatrimestre (ver «Para Mauro»).

### COM4d · Los pases en la pantalla de la materia

**Decisión.**
- En la materia del instituto, después del piloto, la caja del pase (`app/(app)/autodidacta/[id]/page.tsx:350-385`) muestra las ofertas de `ofertasDelInstituto`, cada una con:
  - el nombre del pase;
  - el precio de lista tachado y el precio con el beneficio, más la línea «Beneficio para estudiantes de tu instituto: {n} % off» (COM3);
  - **la fecha límite**: «Vale hasta el 12 de marzo de 2027», con `fechaCompletaDeDiaAR`;
  - el botón, que lleva a `/precios/pagar?plan=pase_alumno&forma=pase&materia=<id>&alcance=<alcance>`, el resumen de siempre con la declaración de BO2.
- Con el pase vigente, la caja dice hasta cuándo y cuál es: «Tenés el pase de todas tus materias de esta mesa hasta el 12/3».
- **El invitado** ve las ofertas con «Para sacar el pase, entrá con tu cuenta de Google. Lo que practicaste viene con vos.» y el botón de entrar del portal. No ve el botón de pagar.
- **El efectivo** (C283): debajo del botón, una línea: «Si pagás en efectivo, el pase se activa cuando se acredita el pago, en uno o dos días hábiles».
- Sin ofertas (sin precios, sin calendario o durante el piloto), la caja no se dibuja.
- Los textos van como `PASES_DEL_INSTITUTO`, Borrador (COM4d), salvo el beneficio y los nombres, que son de Mauro.

**Archivos:**
- `app/(app)/autodidacta/[id]/page.tsx` y un test nuevo, `page.com4d.test.tsx`;
- `components/alumno/pases-del-instituto.tsx` y su test; `components/alumno/pase-con-codigo.tsx`, solo si hace falta pasarle el alcance;
- `lib/autodidacta-server.ts`: `leerMateriaPersonal` devuelve `ofertas` y el pase del instituto vigente;
- `app/(publica)/precios/pagar/page.tsx` y su test: el resumen con el alcance;
- `lib/textos.ts`; `tests/sistema-de-diseno.test.ts`, si exige listar el componente.

**Aceptación** (rojo sin el arreglo):
1. Con el piloto terminado, montos inventados y un calendario ficticio, la materia del instituto muestra tres pases, cada uno con su fecha, y ninguno muestra el pase de siempre.
2. Con el piloto, sin variables o sin calendario, no hay caja.
3. El invitado ve las ofertas y el botón de entrar, y ningún enlace a `/precios/pagar`.
4. Con la variable del beneficio, se ven la lista tachada y el precio con el beneficio; sin ella, solo la lista.
5. `/precios/pagar` con `alcance=mesa_todas` muestra el nombre, la fecha y el total, y la casilla de BO2.
6. `tests/sistema-de-diseno.test.ts` y `tests/nombres-visibles.test.ts`: el nombre accesible de cada botón empieza por lo que se ve.

**e2e:** uno nuevo, `e2e/com4d-pases-del-instituto.spec.ts`, a 390 y a 1280, en claro y en oscuro. El lead levanta el servidor con `MAESTRIA_PILOTO_GRATIS_HASTA` en una fecha pasada, montos inventados en las tres variables (nunca los de Mauro), `MAESTRIA_DESCUENTO_INSTITUTO_PCT=25` y sin `MERCADOPAGO_ACCESS_TOKEN`; con la siembra de COM4b y una cuenta ficticia `stg-com4d-1`:
- la materia de Probabilidad del Instituto Demo muestra los tres pases con su fecha y el beneficio;
- «Todas mis materias de esta mesa» lleva al resumen con el total con el 25 %, la casilla de BO2 y, sin token, «Por ahora el pago es con el link de Mercado Pago» (el camino de hoy sin checkout);
- un invitado `stg-com4d-2` ve las ofertas y el botón de entrar, sin enlace de pago;
- axe sin *serious* ni *critical* y sin desborde a 390;
- nunca se abre Mercado Pago. La IA en 0.

Además corren `bo2-menores-solos`, `br2-entrar-por-el-link` y `bv-portal`.

**Migraciones:** ninguna nueva. **Variables:** las de COM3, COM4a y COM4c. **Textos:** Borrador, más los de Mauro. **De Mauro:** aprobar los textos.

---

## COM5 · Tope mensual del básico gratis (apagado) (C285–C287)

**Problema** (verificado):
- El invitado del portal no tiene ningún tope por materia: `SIN_LIMITE` (`lib/autodidacta-server.ts:270`). Lo único que lo frena es la IA: 8 por día y 6 por hora por invitado (`lib/ai-rate-limit.ts:97-99`) y el pozo (`lib/ai-guard.ts:206-221`). Con el banco (COM2d) la práctica ni siquiera pasa por ahí.
- Cada práctica y cada simulacro quedan en `autodidacta_usos` al generar (`registrarUso`, `app/api/generate-quiz/route.ts:253` y `:368-372`), y el diagnóstico, al terminarlo (`cobrarDiagnosticoUnaVez`, `app/api/autodidacta/[id]/uso/route.ts:34`). La tabla ya alcanza para contar por mes: no hace falta migración.

**Decisión.**
- **Tres variables:** `MAESTRIA_BASICO_TOPE=1` lo prende. `MAESTRIA_BASICO_DIAGNOSTICOS_POR_MES` y `MAESTRIA_BASICO_PRACTICAS_POR_MES` son los cupos; sin ellas, 1 y 4, que son los números que escribió Mauro el 21/12 (constantes con su nombre, no precios).
- **A quién:** a la materia del instituto (la condición de COM3), sin pase vigente (el de la materia o el del instituto, COM4c), **con el piloto terminado** (COM4a) y con la variable prendida. Vale para el invitado y para la cuenta (C287). Las demás materias de «Me preparo solo» siguen con `GRATIS`.
- **Después del piloto, el básico reemplaza a `GRATIS`** en la materia del instituto (C286). Sin la variable del tope, el básico no tiene tope: es lo que pasa hoy con el invitado.
- **El mes es el calendario argentino** (C285): cuenta las filas de `autodidacta_usos` de esa persona y esa materia con `creado_el` desde el día 1 del mes en Argentina. El texto puede decir «el 1 de febrero se renueva».
- **Qué cuenta:**
  - la práctica, salga del banco o se genere porque se agotó un tema (la reposición de COM2d también cuenta);
  - el diagnóstico, al terminarlo, como hoy (CQ1). Se puede generar de nuevo si se cortó, como con `GRATIS`;
  - **el TP del portal no es parte del básico**: con el tope prendido pide el pase (402). Mauro dijo «diagnóstico + prácticas del banco»; queda **para revisar** con él (C286);
  - el simulacro ya es del pase.
- **Al llegar al tope**, `generate-quiz` y `trabajo-practico` dan **402** con `{ pase: true, motivo: 'tope_basico', renuevaEl }`, antes del guard y antes del banco. La pantalla muestra «Ya hiciste las 4 prácticas gratis de este mes en esta materia. El 1 de febrero tenés 4 más, o seguí ahora con un pase.» y la caja de COM4d con el beneficio. El invitado ve, además, que para el pase tiene que entrar con Google.
- **Lo que no se cubre** (C287): un invitado que borra la cookie y entra de nuevo empieza de cero. El tope es por persona y por materia, no por IP. Ese hueco ya lo acotan el pozo, el tope por invitado y el de altas por IP (COM1), y con el banco cuesta casi nada.
- **Pura**, en `lib/autodidacta.ts`: `cupoDelBasico(env)`, `accesoDelBasico({ usosDelMes, cupo })` y `renuevaEl(hoy)`.

**Archivos:**
- `lib/autodidacta.ts` y su test;
- `lib/autodidacta-server.ts` y un test nuevo, `lib/autodidacta-server.com5.test.ts`: la cuenta del mes;
- `app/api/generate-quiz/route.ts` y `app/api/generate-quiz/route.banco.test.ts` (el tope va antes de `prepararBanco`). **Va después de COM2f**, que toca la misma ruta;
- `app/api/autodidacta/[id]/trabajo-practico/route.ts` y su test;
- `app/(app)/autodidacta/[id]/page.tsx` y su test, y `lib/autodidacta.ts` (`errorDeGeneracion`, `:559-574`) para el 402 con `motivo`;
- `lib/textos.ts`: `AUTODIDACTA.topeDelBasico`, Borrador (COM5).

**Aceptación** (los tests 1 a 4 dan rojo sin el arreglo):
1. Con `MAESTRIA_BASICO_TOPE=1`, el piloto terminado y 4 prácticas este mes, la quinta da 402 con `motivo: 'tope_basico'` y `renuevaEl` el 1.º del mes siguiente; no se llama a `guardAiCall`, ni a `generateQuiz`, ni al banco. Con 4 prácticas el mes pasado y ninguna en este, pasa.
2. El segundo diagnóstico terminado en el mes da 402; generar de nuevo uno que no se terminó, no.
3. El TP da 402 con el tope y pasa sin el tope.
4. El 31/1 a las 23:59 y el 1/2 a las 00:01 de Argentina caen en meses distintos (el `TZ` del test es UTC).
5. Sin la variable del tope, con un pase vigente, con el piloto vigente o con una materia que no es del instituto, no hay 402 del básico.
6. Con los cupos en `'2'` y `'6'`, manda la variable; con `'-1'` o `'x'`, los de Mauro.
7. La pantalla del 402 muestra el texto y la caja de los pases; la del invitado, además, el botón de entrar.
8. `tests/` completo en verde.

**e2e:** uno nuevo, `e2e/com5-tope-del-basico.spec.ts`, a 390. El servidor corre con `MAESTRIA_BASICO_TOPE=1`, el piloto en una fecha pasada, `MAESTRIA_BANCO_DEL_PROGRAMA=1` y la siembra de COM2d (así ninguna práctica gasta IA). Con un invitado `stg-com5-1`:
- 4 prácticas del banco de la unidad 1;
- la quinta muestra el texto del tope y el botón de entrar;
- `ai_usage_log` sin filas del invitado con `endpoint = 'autodidacta'`;
- axe sin *serious* ni *critical*.

Además corren `com2-practica-del-banco` y `bv-portal` **sin** la variable del tope, para ver que todo sigue igual.

**Migraciones:** ninguna. **Variables:** las tres de COM5. **Textos:** el del tope, Borrador. **De Mauro:** prenderlo cuando termine el piloto, los cupos si cambian, y si el TP del portal entra al básico.

---

## COM6 · «¿Cómo te fue en la mesa?» y los aprobados

### COM6a · Guardar la respuesta, la 082 (C288)

**Problema** (verificado): ver «Origen». `ComoTeFue` no guarda nada; «aprobados» hoy es `archivada`, que también es una materia que se archivó por otro motivo.

**Decisión.**
- La migración **082**, aditiva e idempotente:
  ```sql
  CREATE TABLE IF NOT EXISTS resultados_de_examen (
    id          SERIAL      PRIMARY KEY,
    user_id     TEXT        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    materia_id  INTEGER     NOT NULL REFERENCES teacher_programs(id) ON DELETE CASCADE,
    turno       TEXT        NOT NULL,      -- 'AAAA-MM-DD' de la fecha del examen, o el nombre del turno del calendario
    resultado   TEXT        NOT NULL CHECK (resultado IN ('aprobe', 'no_aprobe', 'no_rendi')),
    creado_el   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, materia_id, turno)
  );
  ```
  Sin texto libre y sin nota: solo cuál de los tres botones tocó. Es opcional: no contestar no deja fila.
- `POST /api/autodidacta/[id]/como-te-fue { resultado }`: la dueña de la materia, una vez por turno (un segundo `POST` del mismo turno cambia la respuesta). Para una cuenta, el turno es la fecha del examen de la materia.
- En «Me preparo solo», `ComoTeFue` manda la respuesta **antes** de lo que hace hoy: «Aprobé» guarda y archiva, y los otros dos guardan y piden la fecha nueva. Si el guardado falla, sigue igual que hoy y se captura sin datos de la alumna.
- La válvula: `tieneLa082()`. Sin la 082, el `POST` responde 200 sin escribir y la pantalla hace lo de hoy.
- `lib/progreso-compartido.ts:160`: con la 082, `comoTeFue` sale de la respuesta guardada; sin la 082 o sin respuesta, de `archivada`, como hoy.
- **Al traspasar** (COM2e: `traspasarMateriasPersonales` y la unión de BS0b), la materia cambia de dueña y las respuestas pasan con el mismo `INSERT ... ON CONFLICT DO NOTHING` y `DELETE`.

**Archivos:**
- `scripts/082-resultados-de-examen.sql` y `scripts/run-migration-082.ts`;
- `lib/resultados-de-examen.ts` y `lib/resultados-de-examen-server.ts`, con sus tests;
- `app/api/autodidacta/[id]/como-te-fue/route.ts` y su test;
- `components/autodidacta/como-te-fue.tsx` y su test;
- `lib/progreso-compartido.ts` y `lib/progreso-compartido-server.ts`, con sus tests;
- `lib/destinatario-server.ts` y `lib/links-personales-server.ts`, solo el traspaso;
- `tests/migrations.test.ts`, si hace falta.

**Aceptación** (rojo sin el arreglo):
1. La 082 en `tests/migrations.test.ts`, con `IF NOT EXISTS` y sin `DROP`.
2. «No aprobé» guarda `no_aprobe` y después abre la fecha nueva; «Aprobé» guarda `aprobe` y archiva; con el `POST` fallando, archiva igual.
3. El `POST` da 404 con una materia ajena, 400 con `resultado: 'aprobado'`, y con el mismo turno deja una sola fila.
4. Sin la 082, el `POST` da 200 y no escribe.
5. `armarVistaDelPrograma` con una respuesta `no_aprobe` y la materia sin archivar da `comoTeFue` que no es `aprobo`; sin respuesta, lo de hoy.
6. El traspaso lleva las respuestas a la cuenta.
7. `tests/` completo en verde.

**e2e:** uno nuevo, `e2e/com6a-como-te-fue.spec.ts` (hoy ningún spec cubre «¿Cómo te fue?»), con una cuenta `stg-com6-1` y una materia con el examen ayer: «No aprobé» guarda (consulta de solo lectura del spec) y abre la fecha. La IA en 0.

**Migraciones:** la 082 (solo staging). **Variables:** ninguna. **Textos:** ninguno nuevo. **De Mauro:** correr la 082 y decir si el texto de privacidad tiene que nombrar este dato (ver «Para Mauro»).

### COM6b · La pregunta en el portal (C289, C290)

**Problema** (verificado):
- El portal no tiene fecha de examen (ver «Origen»), así que `examenYaPaso` (`lib/autodidacta.ts:142-144`) nunca es true y la tarjeta no aparece.
- El invitado no puede contestar nada: `opinion` da 401 a un invitado (`app/api/autodidacta/[id]/opinion/route.ts:22` y `:38`), y la lista de caminos que se le abren está en el ADR bv0 («Ajustes» 2).

**Decisión.**
- **El disparador del portal** es el calendario (COM4b): la tarjeta aparece desde el día después del `hasta` del último turno de mesa terminado (`ultimoTurnoTerminado`), si la materia se usó antes de ese día (tiene un resultado) y no contestó ese turno. El turno de la fila es el nombre del turno. Sin calendario o sin la 081, no aparece.
- **Al invitado se le abre un camino más** (C289): `POST /api/autodidacta/[id]/como-te-fue`, con `viewerParaMateriaDe` como los otros. Solo escribe su respuesta sobre su materia del portal. Se suma a la lista del ADR bv0 con la fecha.
- **En el portal, «Aprobé» no archiva** (C290): el portal no tiene «Archivadas». Los tres botones guardan y muestran «Gracias por contarnos.». «No aprobé» y «No rendí» no piden fecha, porque el invitado no puede ponerla.
- El texto de los botones en el portal es el de Mauro: «Aprobé», «No aprobé», «No rendí». «Todavía no rendí» queda en «Me preparo solo», donde lleva a la fecha nueva.
- La encuesta (072) en el portal **no entra** acá: abrir `opinion` al invitado es otra decisión, y el informe ya tiene la encuesta de las cuentas.

**Archivos:**
- `app/api/autodidacta/[id]/como-te-fue/route.ts` y un test nuevo, `route.portal.test.ts`;
- `components/autodidacta/como-te-fue.tsx` (modo portal) y su test;
- `app/(app)/autodidacta/[id]/page.tsx` y su test;
- `lib/autodidacta-server.ts`: `leerMateriaPersonal` devuelve `comoTeFuePendiente` para el portal;
- `lib/instituciones-calendario.ts`: `ultimoTurnoTerminado`, si COM4b no la dejó;
- `docs/decisiones/bv0-portal-institucion.md`: el camino nuevo, en «Ajustes»;
- `lib/textos.ts`: `AUTODIDACTA.comoTeFue.portal` (Borrador COM6b, salvo los tres botones, que son de Mauro).

**Aceptación** (rojo sin el arreglo):
1. Con un calendario ficticio y una mesa que terminó ayer, el invitado con un resultado anterior ve la tarjeta; sin resultados, o con la mesa sin terminar, no.
2. El invitado guarda con el `POST`; un invitado con una materia que no es del portal recibe 401; una materia ajena, 404.
3. En el portal, «Aprobé» no llama al `PATCH` de archivar.
4. Contestado el turno, la tarjeta no vuelve; con la mesa siguiente terminada, vuelve.
5. `tests/` completo en verde.

**e2e:** uno nuevo, `e2e/com6b-como-te-fue-en-el-portal.spec.ts`, a 390, con el calendario ficticio de COM4b cargado con una mesa que terminó ayer (lo pone y lo saca el spec) y un invitado `stg-com6-2` con un resultado sembrado: la tarjeta aparece, «No rendí» guarda y la tarjeta se va al recargar; axe sin *serious* ni *critical*. La IA en 0. Además corren `bv-portal` y `cw3-repaso-en-el-portal`.

**Migraciones:** usa la 081 y la 082. **Variables:** ninguna. **Textos:** uno Borrador y los tres botones de Mauro. **De Mauro:** las fechas de las mesas en el calendario.

---

## COM7 · Informe del piloto para el instituto (C291–C293)

**Problema** (verificado):
- La lectura de CU1 (`lib/lectura-del-piloto.ts`) solo la corre un script en una transacción de solo lectura (`scripts/qa/lectura-del-piloto.ts`), y no está en ninguna pantalla.
- Le falta lo que pide Mauro: **prácticas por alumno**, **temas más flojos** y **aprobados**. Tiene entraron, practicaron, 2 o más prácticas, TP y la encuesta con el mínimo de 3 (`:155-160`, `:203-254`).
- Su ventana es «materias creadas en los últimos N días» (`:30`), no un turno.
- `/admin/instituciones/[id]` ya tiene «Cómo va el instituto» (CX3, `lib/como-va-el-instituto-server.ts`), solo con conteos y la supresión de BR3.

**Decisión.**
- Una página nueva, **imprimible**, `/admin/instituciones/[id]/informe` (C291), solo admin, con un enlace desde la ficha del instituto. Se exporta con «Imprimir o guardar en PDF» (`window.print()` y una hoja de estilo de impresión con tokens). Sin librería de PDF.
- **La ventana:** el piloto, desde el `desde` del primer turno del calendario hasta hoy, o un turno elegido de la lista. Sin calendario, los últimos 90 días.
- **Por materia** (programa compartido), con el nombre del programa:
  - entraron, practicaron y practicaron 2 o más veces (lo de CU1);
  - **prácticas por alumno**: la mediana entre los que practicaron, solo con 5 o más;
  - **los temas más flojos**: los 3 con menos aciertos sobre `autodidacta_resultados.por_tema`, solo temas que contestaron **5 o más personas distintas** (C292);
  - **la opinión**: los promedios de la 072 con el mínimo de 3, como hoy. **Sin comentarios** (C292): un texto libre puede identificar a quien lo escribió;
  - **aprobados** (COM6a): aprobé, no aprobé y no rendí, con la supresión de CU1: de 1 a 4 sale «<5», y la complementaria entre los tres.
- **Sin nombres, emails ni ids de personas**: la consulta solo cuenta (C293). Se reusa la de CU1, ampliada, y su supresión. La página no escribe: un test de fuente exige que el módulo del informe no tenga `INSERT`, `UPDATE` ni `DELETE`.
- Arriba del informe, una nota fija: «Datos agregados, sin nombres. Un número de 1 a 4 se muestra como <5.» Es Borrador; si hace falta un texto legal, es de Mauro.

**Archivos:**
- `lib/lectura-del-piloto.ts` y su test: las columnas nuevas (prácticas por alumno, temas, aprobados), sin romper el script;
- `lib/informe-del-instituto-server.ts` y su test: la lectura para la página;
- `app/admin/instituciones/[id]/informe/page.tsx` y su test; `components/admin/instituciones/informe-del-piloto.tsx` y su test;
- `app/admin/instituciones/[id]/page.tsx`: solo el enlace;
- `lib/textos.ts`: `INFORME_DEL_PILOTO`, Borrador (COM7); `tests/sistema-de-diseno.test.ts`.

**Aceptación** (rojo sin el arreglo):
1. Con 6 personas en un tema y 4 en otro, solo el primero puede salir como flojo.
2. Prácticas por alumno con 4 que practicaron sale «<5»; con 5, la mediana.
3. Aprobados: con 3 «aprobé» y 7 «no aprobé», los dos salen «<5» (complementaria); con 0 y 10, salen los dos.
4. Sin la 082, aprobados dice «sin dato (falta la 082)», nunca 0; sin la 081, la ventana es de 90 días.
5. La página da 404 a quien no es admin, y no aparece ningún nombre de persona: el test siembra nombres y mails ficticios y los busca en el HTML.
6. El test de fuente: sin `INSERT`, `UPDATE` ni `DELETE`.
7. El script de CU1 sigue dando lo mismo con las filas de sus tests.
8. `tests/sistema-de-diseno.test.ts`, incluida la hoja de impresión.

**e2e:** uno nuevo, `e2e/com7-informe-del-piloto.spec.ts`, con el admin ficticio, a 1280: abre el informe del Instituto Demo, ve las materias de la siembra, ningún nombre `stg-` aparece, y `page.pdf()` de Playwright genera el PDF sin error. Axe sin *serious* ni *critical*. La IA en 0.

**Migraciones:** ninguna (lee la 081 y la 082 si están). **Variables:** ninguna. **Textos:** Borrador. **De Mauro:** si hace falta un texto legal antes de mandarle el informe al instituto, aunque sean agregados sin nombres, y mandarlo.

---

## COM8 · Aviso cuando se publica la materia pedida (BW1b)

### COM8a · El consentimiento en el pedido y la 083 (C294, C295)

**Problema** (verificado): ver «Origen». El email vive en la marca del borrador (`lib/pedido-de-materia.ts:51-53` y `:72-75`) y se borra al publicar (`lib/programas-compartidos-server.ts:244-253`). `mails_enviados` pide `user_id NOT NULL` (`scripts/054-mails-al-docente.sql`) y su `CHECK` de tipos no tiene uno para esto (065). `elCheckAceptaElTipo` (`lib/email/tipos-server.ts:13-49`) es la válvula para los tipos nuevos.

**Decisión.**
- La migración **083**, aditiva e idempotente:
  - una tabla propia para el aviso, `avisos_de_pedido`: `programa_id` (FK a `programas_compartidos`, `ON DELETE CASCADE`), `user_id` (quien pidió, que ya es una fila de `users`: el invitado o la cuenta, `ON DELETE CASCADE`), `email TEXT NULL`, `consentido_el TIMESTAMPTZ NOT NULL`, `texto_version TEXT NOT NULL`, `enviado_el TIMESTAMPTZ NULL`, `estado` (`pendiente`, `enviado`, `omitido`, `error`), con `UNIQUE (programa_id, user_id)`;
  - el tipo `materia_publicada` en el `CHECK` de `mails_enviados.tipo`, con el molde sin hueco de la 065 (el nuevo `CHECK` con `NOT VALID`, después se borra el viejo y se valida el nuevo, que lista un superconjunto).
- **El email sale de la marca** (C294): el pedido nuevo no lo guarda más en `perfil.pedidoDeAlumno`. Si hay casilla y email, va a `avisos_de_pedido`. DA1 (C223) no cambia, y sigue limpiando los pedidos viejos.
- **La casilla** (C295): «Avisame por mail cuando esté lista», **sin tildar**, que solo se puede tildar con un email escrito. Sin la casilla, el email no se guarda en ningún lado. `texto_version` guarda qué texto de la casilla vio.
- **Los pedidos de antes de COM8 no reciben el mail** (C295): no aceptaron nada explícito, y su email se borra al publicar como hoy.
- **Se borra el email** cuando se manda, cuando se omite, cuando el borrador se archiva o a los 90 días sin publicar. Lo hace la misma función que manda (COM8b) y un barrido en el cron de mails que ya existe (`app/api/cron/mails-docente`).
- La válvula: `tieneLa083()`. Sin la 083, el formulario no muestra la casilla y todo es como hoy.

**Archivos:**
- `scripts/083-aviso-de-materia-publicada.sql` y `scripts/run-migration-083.ts`;
- `lib/pedido-de-materia.ts` y `lib/pedido-de-materia-server.ts`, con sus tests;
- `app/api/i/[slug]/pedir-materia/route.ts` y su test;
- `components/portal/pedir-materia.tsx` y su test;
- `lib/email/tipos-server.ts` y su test: `materia_publicada` en los tipos que piden una migración (con la 083);
- `lib/textos.ts`: `PEDIR_MATERIA.avisame` y su ayuda, Borrador (COM8a);
- `tests/migrations.test.ts`, si hace falta.

**Aceptación** (rojo sin el arreglo):
1. La 083 en `tests/migrations.test.ts`. El test de la SQL exige `IF NOT EXISTS`, ningún `DROP TABLE` ni `DROP COLUMN`, y que el `CHECK` nuevo nombre todos los tipos de la 065 más `materia_publicada`.
2. Un pedido con email y sin casilla no guarda el email en ningún lado: ni en la marca ni en la tabla.
3. Con email y casilla, guarda una fila con `texto_version`, y la marca del borrador no tiene `email`.
4. La casilla aparece sin tildar y deshabilitada sin email; un cuerpo con `avisame: true` y sin email da el error del email.
5. Sin la 083, el formulario no muestra la casilla y el pedido es el de hoy.
6. `elCheckAceptaElTipo('materia_publicada')` da false hasta que el `CHECK` lo nombra.
7. `tests/` completo en verde.

**e2e:** se amplía `e2e/bw1b-pedir-materia.spec.ts`, a 390, que ya intercepta `POST /api/i/instituto-demo/pedir-materia` (la lectura del programa es IA, y el spec la deja en USD 0): la casilla aparece sin tildar y deshabilitada sin email; con el email `stg-com8-1@example.com`, se tilda y el cuerpo interceptado lleva `avisame: true`; sin tildar, no lo lleva. Axe sin *serious* ni *critical*. Que el servidor guarde la fila y no el email en la marca lo cubren los tests 2 y 3, no el e2e.

**Migraciones:** la 083 (solo staging). **Variables:** ninguna. **Textos:** la casilla, Borrador. **De Mauro:** el texto de la casilla y el de privacidad.

### COM8b · El mail al publicar (C296)

**Decisión.**
- Al publicar un borrador que tiene filas en `avisos_de_pedido`, `cambiarEstado` sigue igual y, **después** de que vuelve con `publicado`, la ruta del admin llama a `avisarMateriaPublicada(programaId)`. No se espera para responder al admin y nunca lo hace fallar.
- `avisarMateriaPublicada`, en `lib/pedido-de-materia-server.ts`, con las mismas guardas de `avisarDelPedido` (`:104-159`), más una propia:
  - `MAESTRIA_AVISO_MATERIA_PUBLICADA=1` (apagada) **y** `MAESTRIA_MAILS_ACTIVOS=1` **y** Resend (C296);
  - fuera de producción real, solo a `ADMIN_EMAILS` o `delivered@resend.dev` (`destinatarioPermitido`, `produccionRealAhora`);
  - cada envío se registra en `mails_enviados` con `user_id` de quien pidió, tipo `materia_publicada` y clave `materia-<programaId>`, así es uno solo;
  - con `Idempotency-Key` `materia-publicada:<programaId>:<userId>`.
- **El mail:** asunto «Ya está {materia} para practicar»; una línea, «Pediste {materia} en {instituto} y ya la podés practicar.», el botón «Practicar», que va al portal (`/i/<slug>`), y al pie «Te escribimos porque lo pediste. No te vamos a volver a escribir por esto.». Sin el nombre de la persona, sin link personal, sin seguimiento. Todo Borrador (COM8b).
- Después de mandar o de omitir, el `email` de la fila queda en `NULL`.

**Archivos:**
- `lib/pedido-de-materia.ts` (`armarMailDeMateriaPublicada`) y `lib/pedido-de-materia-server.ts`, con sus tests;
- `app/api/admin/programas/[clave]/route.ts`, que es la que llama a `cambiarEstado`, y su test;
- `app/api/cron/mails-docente/route.ts` (el cron de mails que ya existe), para el barrido de los 90 días, y su test;
- `lib/textos.ts`: `PEDIR_MATERIA.mailPublicada`, Borrador.

**Aceptación** (rojo sin el arreglo):
1. Sin la variable, publicar no llama a `fetch` y la fila queda `pendiente` con el email.
2. Con las tres guardas y `fetch` espiado: un envío a la dirección de la fila, con la clave, y la fila queda `enviado` y con el email en `NULL`. Publicar, archivar y publicar otra vez no manda un segundo mail.
3. Fuera de producción real, una dirección que no es de admin se omite (`omitido`) y su email también queda en `NULL`.
4. Resend respondiendo 500: la fila queda `error`, el admin recibe su 200 y nada lanza.
5. El HTML del mail escapa el nombre de la materia y no tiene `#` ni colores fuera de los del mail de BW1b.
6. El barrido borra el email de una fila de 91 días sin publicar.
7. `tests/` completo en verde.

**e2e:** uno nuevo, `e2e/com8b-aviso-al-publicar.spec.ts`, con el admin ficticio, sin la variable. Un helper del spec siembra en staging, sin IA, un borrador ficticio `stg-com8-` asignado al Instituto Demo con una fila en `avisos_de_pedido` (email `stg-com8-2@example.com`). El admin lo publica y el spec comprueba (consulta de solo lectura) que no hay fila en `mails_enviados` y que el aviso sigue `pendiente`. **El envío real no se corre en el e2e**: lo cubre el test 2. Si el lead quiere verlo una vez, lo hace con la variable prendida y el email del pedido en `delivered@resend.dev`, que es la dirección de prueba de Resend, y lo anota en el informe.

**Migraciones:** usa la 083. **Variables:** `MAESTRIA_AVISO_MATERIA_PUBLICADA`. **Textos:** el mail, Borrador. **De Mauro:** el texto del mail y el de privacidad, y prender el envío a personas reales.

---

## Orden

1. **Primero y en paralelo**, como mucho 3 programadores:
   - **COM4a**, P0: tiene que estar en la integración **antes de que salgan los links**, igual que COM1. Se integra apenas pasa;
   - **COM3**, puro y del cobro: no comparte archivos con COM4a salvo `institutoDeLaMateria` (la primera rama que llega la crea);
   - **COM4b**, la 081 y el calendario en el admin.
2. **También en paralelo**, cuando se libere un programador: **COM6a** (la 082 y `ComoTeFue`) y **COM8a** (la 083 y el formulario). No tocan los archivos de los anteriores, y los números de las migraciones ya están fijos.
3. Después de COM3 y COM4b: **COM4c**. Toca `lib/autodidacta-server.ts` como COM4a, así que va después de que COM4a esté integrado.
4. Después de COM4c: **COM4d** (la pantalla).
5. Después de COM4c y **de COM2f** (los dos tocan `app/api/generate-quiz/route.ts`): **COM5**.
6. Después de COM6a y COM4b: **COM6b**.
7. Después de COM6a: **COM7**. La lectura puede empezar antes; los aprobados se suman al final.
8. Después de COM8a: **COM8b**.
9. La suite completa, `tsc` y el build sobre `tanda-com/integracion`. Después, el merge a `loop7/pre`.

**En serie, por los archivos compartidos:**
- `lib/autodidacta-server.ts`: COM4a → COM4c → COM4d → COM5 → COM6b;
- `app/(app)/autodidacta/[id]/page.tsx`: COM4a → COM4d → COM5 → COM6b;
- `lib/pagos*.ts`: COM3 → COM4c.

**Tamaños:**
- COM3: S;
- COM4a: S;
- COM4b: M;
- COM4c: L;
- COM4d: M;
- COM5: M;
- COM6a: M;
- COM6b: S;
- COM7: M;
- COM8a: M;
- COM8b: S.

## Fuera de esta tanda

- **Un porcentaje por instituto.** Es una columna (o una clave del calendario) cuando haya un segundo instituto con otro beneficio (C273).
- **Excluir medios de pago o limitar cuotas en Mercado Pago** (C283). Si Mauro lo pide, es una línea en `crearPreferencia`.
- **Pagar sin cuenta.** El invitado entra con Google para pagar (C284).
- **Devolver un pase.** Un reembolso de Mercado Pago no desacredita (LS369, `lib/pagos-server.ts:271-272`): sigue siendo una decisión de una persona.
- **La encuesta (072) para el invitado del portal.** Es abrirle `opinion`, y va aparte.
- **Avisar por mail que la mesa terminó, que el pase vence o que el básico se renovó.** Son mensajes a personas reales y no los pidió Mauro.
- **Cambiar el pase de siempre** de «Me preparo solo» fuera del instituto: queda igual.

## Decisiones del consejo

| # | Tema | Opciones | Qué se eligió y por qué | Ganó | Perdió | Cómo se vuelve atrás |
|---|---|---|---|---|---|---|
| C273 | Dónde vive el porcentaje del instituto | (a) una variable global; (b) una columna de `instituciones` (migración); (c) el `jsonb` `carreras` | **(a).** Mauro permite la variable, hay un solo instituto, y los precios ya viven en variables. La (c) rompe la forma de `carreras`. La (b) se agrega cuando haya un segundo instituto con otro beneficio | riesgo, ingeniería | producto, que quería el campo ya | se saca la variable |
| C274 | A quién se le aplica | por la materia (programa → instituto con portal activo) / por un código / por lo que diga el navegador | **Por la materia, en el servidor.** Cubre el portal y `/preparar` con un programa del instituto. Un código se comparte afuera; el navegador no decide un monto | riesgo | producto, que quería también un código del instituto (los códigos de hoy siguen andando) | `git revert` |
| C275 | Descuento y código juntos | sumarlos / el mayor | **El mayor, sin sumar.** Sumar 40 % y un código del 70 % da casi gratis por error de carga. El código que no se aplica no se gasta | riesgo, ingeniería | producto | `git revert` |
| C276 | El piloto | (a) solo el invitado, como hoy; (b) también las cuentas, por la materia; sin la variable, como hoy; (c) lo mismo, y sin la variable el piloto sigue | **(c).** Mauro dijo «gratis para todos hasta las mesas de marzo», y hoy una cuenta del portal llega al 402 después de 2 prácticas. Olvidarse la variable no puede empezar a cobrar | ux, producto | ingeniería, que prefería (b) | se carga una fecha pasada |
| C277 | Las fechas de mesa y cuatrimestre | variables de entorno / una tabla / un `jsonb` en `instituciones` (081), editable en el admin | **El `jsonb`, editable en el admin.** Cada instituto tiene su calendario, lo usan COM4, COM6 y COM7, y Mauro lo carga sin deploy, como los programas | producto, ingeniería | riesgo, que quería variables para no escribir desde el admin | la 081 es aditiva; con el calendario vacío no hay pases |
| C278 | Dónde vive cada pase | escribir `pase_hasta` en cada materia / una tabla por persona e instituto | **La de una materia, en `pase_hasta`; los de todas, en `pases_del_instituto`.** Así cubren las materias que empiece después de pagar | ingeniería | producto, que quería todo en la materia | `git revert`; la tabla queda sin uso |
| C279 | Cómo se cobra | valores nuevos en `pagos.plan` / `pase_alumno` con `detalle.alcance` | **`detalle.alcance`.** Cambiar los `CHECK` de la 039 y la 038 pide borrar y volver a crear, y no hace falta | riesgo | ingeniería, que quería valores limpios | `git revert` |
| C280 | La fecha límite | se calcula al acreditar / se fija al cobrar | **Al cobrar**, en `detalle.hasta`, y se muestra en el pase antes de pagar. Lo que se compró no cambia si cambia el calendario | ux, riesgo | — | `git revert` |
| C281 | El pase de siempre en la materia del instituto | se ofrece también / lo reemplazan los tres | **Lo reemplazan.** Cuatro pases confunden, y «hasta el examen + 7» no sirve sin fecha | producto, ux | ingeniería, que quería dejar los dos | `git revert` |
| C282 | El canje del 100 % | para los tres / solo el de una materia | **Solo el de una materia.** El «uno por persona y por código» de BI4 se apoya en la materia | riesgo | producto | `git revert` |
| C283 | Los medios de Mercado Pago | dejar todo / excluir el efectivo / excluir el dinero en cuenta | **Dejar todo** y avisar que el efectivo tarda. Para una alumna sin tarjeta, el dinero en cuenta y el efectivo son la puerta | producto, ux | riesgo, que quería sacar el efectivo | una línea en `crearPreferencia` |
| C284 | El invitado y el pago | pagar como invitado / entrar con Google | **Entrar con Google.** Un pago tiene que quedar en una cuenta que la alumna pueda volver a abrir; el traspaso se lleva lo practicado | riesgo, ingeniería | ux | `git revert` |
| C285 | El mes del tope | 30 días corridos / mes calendario argentino | **El mes calendario.** «El 1 de febrero se renueva» se entiende sin hacer cuentas | ux | ingeniería, por la coherencia con los planes del docente | `git revert` |
| C286 | El básico en la materia del instituto | sumarlo a `GRATIS` / reemplazarlo; el TP adentro o afuera | **Lo reemplaza, y el TP pide el pase con el tope prendido**, porque Mauro escribió «diagnóstico y prácticas del banco». **Para revisar con Mauro** | riesgo, producto | ux, que quería el TP en el básico | se apaga la variable |
| C287 | Por quién cuenta el tope | por persona y materia / por IP | **Por persona y materia.** Por IP cortaría a un curso entero detrás del wifi (COM1). El que borra la cookie empieza de cero: lo acotan el pozo y COM1 | ingeniería | riesgo | `git revert` |
| C288 | Los aprobados | derivarlos de `archivada` / una tabla (082) | **La tabla**, con tres valores y sin texto. `archivada` no distingue «aprobé» de «la saqué de la lista» | producto, ingeniería | riesgo, que no quería otra tabla con personas | la 082 es aditiva; sin ella, lo de hoy |
| C289 | La pregunta en el portal | solo para cuentas / abrirle un camino al invitado | **Abrirle un camino**, solo `POST` de su respuesta y sobre su materia del portal. La mayoría del portal son invitados: sin esto, no hay aprobados | ux, producto | riesgo | `git revert`; el camino se saca del ADR bv0 |
| C290 | «Aprobé» en el portal | archivar / solo guardar | **Solo guardar.** El portal no tiene «Archivadas» | ux | — | `git revert` |
| C291 | Cómo se exporta el informe | una librería de PDF / una página imprimible | **La página imprimible**, con «Guardar en PDF» del navegador. Sin dependencias ni servidor de PDF | ingeniería | producto, que quería un PDF con un clic | `git revert` |
| C292 | Qué entra al informe | todo / lo agregado con supresión | **Lo agregado:** «<5» de 1 a 4, la complementaria, el mínimo de 3 para los promedios, temas con 5 o más personas y **sin comentarios** | riesgo | producto, que quería los comentarios | `git revert` |
| C293 | De dónde sale el informe | una consulta nueva / la de CU1 ampliada | **La de CU1 ampliada**, con un test de fuente sin escrituras. Una sola supresión para el script y la página | ingeniería, riesgo | — | `git revert` |
| C294 | Dónde vive el email del aviso | dejarlo en la marca hasta el aviso / una tabla propia (083) | **La tabla propia**, que se vacía al mandar, al omitir o a los 90 días. DA1 no cambia | riesgo, ingeniería | producto, porque la marca era más simple | la 083 es aditiva; sin ella, lo de hoy |
| C295 | El consentimiento | el texto de ayuda de hoy alcanza / una casilla sin tildar; los pedidos viejos sí o no | **La casilla sin tildar, y los pedidos viejos no reciben nada.** Nadie aceptó un mail de forma explícita | riesgo | ux y producto, que querían avisarle también a quien ya dejó el email | Mauro decide otra cosa |
| C296 | El envío | prendido con los mails / una variable propia apagada | **Una variable propia apagada**, además de `MAESTRIA_MAILS_ACTIVOS`, y fuera de producción real solo a admin. Son mails a personas reales | riesgo | — | se saca la variable |
| C297 | El orden | COM4c primero porque es lo que cobra / COM4a primero | **COM4a primero y apenas pasa a la integración**, con COM3 y COM4b en paralelo: es lo único de esta parte que hace falta antes de los links | producto, riesgo | — | — |

## Para Mauro

**Antes de mandar los links (con COM1):**
- **Mergear COM4a cuando quieras.** Sin la variable, el piloto ya es gratis también para quien entra con Google. Hoy esa alumna llega al «Ya usaste lo gratis» después de 2 prácticas.
- **La fecha de fin del piloto:** `MAESTRIA_PILOTO_GRATIS_HASTA`, en `AAAA-MM-DD`, en Vercel. Recomendación: el último día de las mesas de marzo de 2027. Hasta esa fecha no se cobra nada en las materias del instituto, aunque estén cargados los precios.

**Los precios (COM3 y COM4), cuando quieras empezar a cobrar:**
- Cargar en Vercel, con tus montos (los de abajo son los tuyos del 21/12, como ejemplo):
  - `MAESTRIA_PRECIO_PASE_MESA_MATERIA=8000`;
  - `MAESTRIA_PRECIO_PASE_MESA_TODAS=14000`;
  - `MAESTRIA_PRECIO_PASE_CUATRIMESTRAL=20000`;
  - `MAESTRIA_DESCUENTO_INSTITUTO_PCT=40`, que da 4.800, 8.400 y 12.000.
- **Correr la 081** en producción y cargar en `/admin/instituciones` las fechas reales de las mesas y los cuatrimestres del instituto. Sin calendario no se ofrece ningún pase.
- **Decidir:** si el pase cuatrimestral cubre también la mesa que viene justo después del cuatrimestre. Hoy, en el plan, vence el último día del cuatrimestre. Recomendación: que llegue hasta el fin de esa mesa, porque es cuando más se practica. Si decís que sí, es un cambio chico en `ofertasDelInstituto`.
- **Mercado Pago:** la integración de hoy no excluye ningún medio. Según la documentación pública de Checkout Pro, en Argentina aceptaría **dinero en cuenta**, Cuotas sin Tarjeta, efectivo en Rapipago y Pago Fácil (queda pendiente hasta que se paga, y el pase se activa solo después) y tarjeta, también para quien no tiene cuenta de Mercado Pago. Depende de lo que tengas habilitado en tu cuenta. **No se pudo probar** sin las credenciales `TEST-` (BQ1). Recomendación: cargarlas en staging con el [paso a paso](bq1-mercado-pago-paso-a-paso.md), así se prueba un pago con dinero en cuenta, uno en efectivo y uno en cuotas antes de cobrar de verdad. Si preferís sacar el efectivo o limitar las cuotas, es una línea.
- **Aprobar** los nombres y los textos de los pases (Borrador COM4c y COM4d), y el borrador legal de menores de BO2, que es la declaración que piden los tres pases.

**El tope del básico (COM5):**
- Prenderlo cuando termine el piloto: `MAESTRIA_BASICO_TOPE=1`. Los cupos son los tuyos (1 diagnóstico y 4 prácticas por materia por mes) salvo que cargues `MAESTRIA_BASICO_DIAGNOSTICOS_POR_MES` o `MAESTRIA_BASICO_PRACTICAS_POR_MES`.
- **Decidir:** si el TP del portal entra en el básico. En el plan, con el tope prendido, el TP pide el pase. Recomendación: que pida el pase, porque es lo más caro de la IA y no está en lo que escribiste.
- Aprobar el texto del tope (Borrador COM5).

**«¿Cómo te fue?» y el informe (COM6 y COM7):**
- Correr la **082** en producción.
- Con el calendario cargado, la pregunta aparece en el portal después de cada mesa.
- **Decidir** si hace falta un texto legal antes de mandarle el informe al instituto. Son solo agregados sin nombres, con «<5» para los números chicos y sin comentarios. Recomendación: una línea en `/privacidad` que diga que el instituto recibe números agregados de su portal, con tu aprobación.
- Aprobar los textos (Borrador COM6b y COM7), y mandar el informe cuando quieras.

**El aviso de la materia pedida (COM8):**
- Correr la **083** en producción.
- Aprobar el texto de la casilla, el del mail y el de `/privacidad` (que el email del pedido se guarda solo si se tilda la casilla y se borra al avisar o a los 90 días).
- Prender `MAESTRIA_AVISO_MATERIA_PUBLICADA=1`: desde ahí salen mails a personas reales.
- **Decidir** si querés avisarle también a quien dejó el email antes de COM8, sin la casilla. Recomendación: no, porque no aceptó nada explícito (C295). Su email se borra al publicar, como hoy.

**Las migraciones en producción, en orden:** la 075 a la 080 (pendientes de COM2 y de antes), la 081, la 082 y la 083. Cada una tiene su válvula: sin ella, la app hace lo de hoy.

**El costo:** ningún ítem de COM3 a COM8 usa IA. El gasto de la tanda sigue siendo el de COM2h.
