# Tanda COM, plan del consejo: la capacidad del piloto (COM1) y el banco de preguntas por programa (COM2) (22/12)

Va a `loop7`. Rama `tanda-com/integracion`, que sale de `loop7/pre` en `c91ac321`. Las decisiones de Mauro están en [tanda-com-2026-12-21.md](tanda-com-2026-12-21.md) y mandan sobre todo lo que sigue. El consejo convierte COM1 y COM2 en ítems chicos y decide lo reversible (C258–C272). Lo de COM3 a COM8 queda esbozado al final.

**Origen**
- **COM1.** CX4 y CY3 midieron el día del piloto ([capacidad-del-piloto-cx4-2026-12-21.md](../calidad/capacidad-del-piloto-cx4-2026-12-21.md)). Con tres cursos de 30 detrás del wifi del instituto, lo que corta primero es la IP y no la plata: 30 de 90 no entran en la primera hora. El link del curso queda a una vista del tope con un solo curso de 30.
- **COM2.** Hoy cada práctica gratis del portal es una generación con su verificación: USD 0,0267 de mediana y 0,0447 de p90 (CX4, staging). Mauro calculó que así el plan gratis no cierra. Su análisis está en su Project y no en el repo, así que el consejo no lo pudo revisar. Con los costos de CX4, un alumno gratis que en un mes hace 1 diagnóstico y 4 prácticas (los números de COM5) cuesta entre USD 0,13 y 0,22 por materia. La medición de COM2h dice cuánto es de verdad, antes y después.

**El debate, resumido**
- **Producto** quería que el banco sirviera también cuando falta un solo tema, completando con lo generado, y que la docente del instituto pudiera ver el banco. Perdió las dos (C264 y C262): se puede hacer más adelante y hoy agranda la tanda.
- **Ux** pidió que la alumna no note ninguna diferencia: el mismo contrato del stream, las mismas pantallas y ningún texto nuevo para ella. Ganó (C265).
- **Ingeniería** pidió un banco propio, separado del Banco de la docente, que es otra cosa y además lo recorre el equipo B. También pidió la clave del tema por nombre y no por id, y que cuando se agota un tema se genere la práctica entera. Ganó (C262, C263, C264).
- **Riesgo** exigió:
  - que al banco entren solo preguntas verificadas, sin texto del navegador y con el tema que sale del temario del servidor;
  - un tope de gasto por lote, escrito;
  - que nada cueste plata en producción sin un clic del admin con el costo a la vista;
  - que todo quede apagado sin la 080 o sin la variable.

  Ganó (C266, C267). Perdió el valor de la IP: quería 120 y quedó en 150 (C259).

## Reglas

- Una rama por ítem: `tanda-com/<ítem>`, que sale de `tanda-com/integracion`.
- Los programadores no levantan servidores ni corren e2e. El lead corre los e2e contra :3000, de a un Playwright por vez, con `npm run dev:staging`, y COM2h con `scripts/qa/dev-staging-claude.sh`.
- La siembra va con el prefijo `stg-com<n>-` y se limpia al final. Los datos son siempre ficticios.
- **Migraciones: solo la 080**, aditiva e idempotente, con válvula y **solo en staging**. La corre el lead en staging, y en producción la corre Mauro.
- **Variables nuevas** (todas apagadas por defecto, ningún precio):
  - `MAESTRIA_BANCO_DEL_PROGRAMA=1` prende el banco: servir, reponer y sumar;
  - `MAESTRIA_BANCO_TOPE_USD_POR_LOTE` es el tope de gasto de un lote del botón del admin. Sin ella no hay botón;
  - `AI_GUEST_DAILY_BUDGET_USD` ya existe, y COM1 solo recomienda un valor.
- **IA: Gemini USD 0.** De Claude, la tanda tiene un **tope propio de USD 3,5 en staging**, todo de COM2h, dentro de los USD 15 que quedan del loop. Cualquier script o medición con IA real **se niega a arrancar** si el uso `generar_cuestionario` o `verificar_pregunta` resuelve a Google (el molde es `scripts/qa/medir-cortas-con-ia.ts`). Cada corrida queda anotada en el informe.
- **Nada corre solo en producción.** Ni la 080, ni las variables, ni el armado del banco.
- **Sin textos legales.** Los textos nuevos de interfaz, que son solo los del admin en COM2g, van como **Borrador** en `lib/textos.ts`, igual que `PEDIDO_LISTO`.
- **Lo que es del equipo B no se toca** ([equipo-b-2026-12-22.md](equipo-b-2026-12-22.md)). B recorre el Banco de la docente, así que COM2 no toca `lib/banco*.ts`, `app/(app)/teacher/banco/**` ni sus componentes. De ahí se importa sin cambios `huellaDePregunta` de `lib/banco-huella.ts`. Lo nuevo va en `lib/programas-compartidos-banco*.ts`, que está en el terreno de A.
- **Cada programador corre la carpeta `tests/` completa** antes de entregar, además de sus tests: la 080 entra en `tests/migrations.test.ts`.
- El banner del demo no se toca.

---

## COM1 · Capacidad del piloto (P0, antes de que Mauro mande los links)

### COM1a · Más altas por IP para entrar al portal (C258, C259)

**Problema** (verificado en `c91ac321`):
- `lib/tope-de-escrituras.ts:101`: `POST /api/i/<slug>/entrar` tiene su regla propia, de 60 por hora por IP (`soloPorIp`, grupo `portal-entrar`). Un curso de 90 detrás del wifi del instituto deja a 30 afuera en la primera hora. Lo leen `«Hay muchas entradas desde esta conexión. Probá en unos minutos.»` (`PORTAL.errores.tope`, escenario B de CX4).
- El tope vive en el proxy (`lib/decidir-proxy.ts:85`), en memoria, y **no lee la base**: no puede saber si el portal está prendido.
- La ruta solo escribe con el portal prendido. `app/api/i/[slug]/entrar/route.ts:27-28` devuelve el 404 antes de crear nada si `leerPortal(slug)` da null, que pasa con la variable global apagada, con `portal_activo` en false o sin la 074. El alta es `crearInvitadoDelPortal` (`lib/portal-entrada-server.ts:14-19`), una fila de `users`.
- Lo que acota el gasto no es la IP. Es el pozo de invitados (`lib/ai-guard.ts:206-221`) y el tope por invitado, de 8 por día y 6 por hora (`lib/ai-rate-limit.ts:97-99`). Ninguno de los dos cambia.

**Decisión.**
- La regla `portal-entrar` pasa de 60 a **150 por hora por IP**. Es una constante en el código, no una variable (C258).
- Como la ruta no escribe nada sin el portal prendido, subir la regla **solo abre la puerta en un portal activo**. Contra uno apagado, los 150 pedidos dan 150 respuestas 404 y ninguna fila.
- El cálculo de 150:
  - 90 del curso;
  - un 10 % que vuelve a entrar desde otro navegador o sin la cookie (BS0b): 99;
  - otro curso de 30 que llega en la misma hora: 129.

  Se redondea a 150 (C259).
- El tope por invitado (8 por día, 6 por hora), el pozo y `escrituras-sin-cuenta` (300 por minuto) **no cambian**.
- Se actualizan los comentarios que dicen «60 por hora», en `lib/tope-de-escrituras.ts:100`, `lib/portal-entrada-server.ts:5-6` y `app/api/i/[slug]/entrar/route.ts:22`.
- En el documento de CX4 se agrega un apartado «COM1 (22/12)» con los topes nuevos y los escenarios recalculados. Lo de antes queda como historia y no se reescribe.

**Archivos:**
- `lib/tope-de-escrituras.ts` y `lib/tope-de-escrituras.test.ts`.
- `lib/capacidad-del-piloto.test.ts`, y `lib/capacidad-del-piloto.ts` solo para comentarios.
- `lib/portal-entrada-server.ts`, para el comentario.
- `app/api/i/[slug]/entrar/route.ts` (el comentario) y su `route.test.ts`.
- `docs/calidad/capacidad-del-piloto-cx4-2026-12-21.md`, con el apartado nuevo.
- Un e2e nuevo, `e2e/com1-topes-del-portal.spec.ts`, compartido con COM1b.

**Aceptación** (los tests 1 y 2 dan rojo sin el arreglo):
1. `reglaDeTope('POST', '/api/i/instituto-demo/entrar', false)` da `{ grupo: 'portal-entrar', max: 150, soloPorIp: true }`.
   - La expectativa de hoy, `max: 60` en `lib/tope-de-escrituras.test.ts:224`, **se sustituye** y queda anotada en el commit.
   - Con la misma IP, los pedidos 1 a 150 pasan y el 151 recibe 429 con `PORTAL.errores.tope`. Otra IP no se ve afectada.
2. Con los topes del código, en `escenariosDelPiloto(COSTOS, topesDelCodigo(6))`, el escenario B (90 × 2) da `cortaLaIp: false` y `invitadosQueQuedanAfuera: 0`. Los tests con topes inventados (`TOPES`, `:26`) no se tocan.
3. Ruta: con `leerPortal` en null, 200 pedidos seguidos no llaman nunca a `crearInvitadoDelPortal`. Si ese test ya existe, se amplía.
4. `tests/` completo en verde.
5. **e2e `com1-topes-del-portal`** contra :3000, con el Instituto Demo y el portal prendido. Cada corrida usa una IP de documentación única en `x-real-ip` (198.51.100.x), porque el contador vive en memoria:
   - 150 `POST /api/i/instituto-demo/entrar` con `{ nombre: '' }`: cada uno da 400 `needsName` y ninguno crea una fila, pero todos cuentan para el tope;
   - el pedido 151 da 429 con el texto del portal;
   - con otra IP, un alta real (`stg-com1-1`) da 200 y se borra al final;
   - la IA queda en 0.

   Además corre `bv-portal`.

**Regla de medición:** no es de rendimiento, así que no lleva A/B. La medida es el escenario B de CX4 recalculado con la función, que debe dar **0 invitados afuera**.

### COM1b · El link del curso aguanta un curso de 90 (C260)

**Problema** (verificado):
- `lib/tope-de-escrituras.ts:85`: el link del curso (`/i/<slug>/c/<token>`) tiene 60 vistas por hora por IP.
- La alumna que llega sin sesión lo abre dos veces, antes de Google y a la vuelta (`components/portal/sumarse-al-curso.tsx:73`, CY3).
- Un curso de 30 da 61 vistas: queda afuera 1. Un curso de 90 son 181 vistas, y quedan afuera 90 en su vuelta de Google.
- Mauro lo dejó entre sus pendientes, «el del link del curso», en DD («Para Mauro»).
- El tope protege la base del martilleo: cada vista consulta el hash del token. Con 256 bits no hay nada que adivinar.

**Decisión.**
- `link-de-curso` pasa de 60 a **200 por hora por IP**: 90 × 2 + 1 = 181, redondeado.
- El link personal (`link-personal`, 60) no cambia, porque no es del portal.
- Es parte de COM1 porque es el mismo caso que Mauro escribió: un curso de 90 que entra en la primera hora (C260).

**Archivos:**
- `lib/tope-de-escrituras.ts` y su test.
- `lib/capacidad-del-piloto.ts`: suma a `escenariosDeLosLinksDelPiloto` el escenario `{ alumnas: 90, cursos: 1, vistasPorAlumna: 2, vistasDeLaDocente: 1 }`.
- `lib/capacidad-del-piloto.test.ts`.
- El e2e de COM1a.

**Aceptación:**
1. **Rojo sin el arreglo.**
   - `reglaDeTope('GET', '/i/instituto-demo/c/abc', false)` da `max: 200`. Se sustituye `:277` de `lib/tope-de-escrituras.test.ts`.
   - `lib/capacidad-del-piloto.test.ts:151-155` pasa a 200.
   - `:287` pasa de `[1, 60]` a `[0, 0, 0]`, con el escenario de 90 agregado.

   Las tres sustituciones quedan anotadas en el commit.
2. Mutación: con la regla en 199, el escenario de 90 da 0 afuera; con 180, da 1.
3. **e2e**, en el mismo spec y con otra IP única:
   - 200 `GET /i/instituto-demo/c/<token inventado>` dan la página «Este link no sirve» (404), no la de texto;
   - la vista 201 da 429 con `TOPES.vasMuyRapido`.

   Además corren `cx1-del-portal-al-curso` y `dd3-link-que-no-sirve`.

### Para Mauro (COM1): el pozo de invitados

**No se cambia nada en el código ni en producción.** El valor por defecto del código sigue en 3 (`lib/ai-usage.ts:75`) y producción tiene 6 en Vercel, según tu dato, que no se pudo verificar desde acá.

**Recomendación del consejo:** `AI_GUEST_DAILY_BUDGET_USD=10` desde el día que salen los links hasta que COM2 esté prendido en producción. Después, **volver a 6**. Además, `AI_DAILY_BUDGET_USD` en **20** o más si hoy está en 15 (el valor por defecto, `lib/ai-usage.ts:53`).

**El cálculo** usa los costos de CX4 por práctica, con su verificación: USD 0,026727 de mediana y 0,044657 de p90. El pozo mira las últimas **24 horas móviles**, así que el turno mañana y el turno noche comparten el mismo pozo.

Regla: pozo ≥ invitados del día × prácticas por invitado × costo p90 × 1,1.
- El 1,1 cubre el minuto de caché (`lib/ai-guard.ts:112`) y las filas `pending` que no suman (LS240).
- Con un día de 90 invitados que hacen 2 prácticas: 90 × 2 × 0,044657 × 1,1 = **8,84 → 10**.

| Pozo | 90 invitados × 2 (un turno) | 180 × 2 (dos turnos) | Peor caso: 90 × 8 | Lo máximo en 30 días si se agota todos los días |
|---|---|---|---|---|
| 6 (hoy) | mediana 4,81, no corta; p90 8,04, corta a las 10:59 | mediana 9,62, corta | corta a las 9:15 (mediana) | USD 180 |
| **10** | mediana y p90, no corta | mediana 9,62, no corta; p90 16,08, corta | corta a las 10:05 (mediana) | USD 300 |
| 15 | no corta | p90 16,08, corta cerca del final | corta a las 11:07 (mediana) | USD 450, y se come todo el global de 15 |

- **Por qué 10 y no 15:** el pozo de invitados es parte del global (`lib/ai-usage.ts:60-73`). Con 15 de 15, un día fuerte de invitados deja sin IA a las docentes y a los alumnos con cuenta. Con 10 de 20 les quedan 10.
- **Por qué volver a 6 con COM2:** con el banco, la práctica gratis no llama a la IA salvo cuando se agota un tema. El pozo deja de ser el cuello.
- **Lo que no se sabe:** cuántas prácticas hace en un día un alumno de verdad, y si el instituto tiene una IP o varias. Con el piloto real, BT1 y la lectura de CX4 lo dicen.

---

## COM2 · Banco de preguntas por programa (P0 económico)

La arquitectura está en el ADR [com2-banco-por-programa.md](../decisiones/com2-banco-por-programa.md): el modelo de datos, cómo se arma, cómo se consume, cómo suma el pase, cómo se verifica y los riesgos. Acá están los ítems.

**Qué hay hoy** (verificado en `c91ac321`):
- **La práctica del portal genera siempre.** La materia del invitado es una materia personal (`teacher_programs.personal`) con `programa_compartido_id`, copiada del programa (`app/api/i/[slug]/materias/route.ts:21-48`, `lib/materia-del-programa-server.ts:62-72`).
  - Cada práctica es un `POST /api/generate-quiz`, que pasa por `guardAiCall` con el cubo `autodidacta` (`app/api/generate-quiz/route.ts:146-171`).
  - El invitado del portal entra sin pase (`:148-161`).
  - El stream genera y verifica cada pregunta (`:312-345`).
- **El verificador** es `verificarPregunta` (`lib/verificar-pregunta.ts:150`), que resuelve a ciegas y revisa la coherencia en una sola llamada. Para el alumno corre con `soloVerificadas` (BE1, `app/api/generate-quiz/route.ts:326`), así que nunca le sale una «mal» ni una «sin verificar».
  - Cada veredicto sale por `alVeredicto` (`lib/quiz-generation.ts:1993-2004`) y cada pregunta emitida por `alPregunta` (`app/api/generate-quiz/route.ts:333-344`).
  - Solo tienen clave única `multiple_choice`, `true_false` y `numeric` (`lib/verificar-pregunta.ts:47`). El resto queda como «no_aplica».
- **Los modelos** salen de `modeloPara(uso)` (`lib/modelos-ia.ts:423`). Sin variable, es Gemini (`AI_MODEL`).
  - En staging, la generación es `claude-haiku-5-5` y el verificador `claude-sonnet-5-5` (tabla de CX4).
  - En producción, Mauro confirmó `MAESTRIA_MODELO_VERIFICAR_PREGUNTA=anthropic/claude-sonnet-5-5` (roadmap, punto 1). El modelo que genera en producción no se ve desde el repo.
- **BW0** (`lib/consigna-sin-formato.ts`) descarta en la generación lo que pide mirar algo que no se ve (`lib/quiz-generation.ts:1741`). El prompt lleva `REGLA_SIN_FORMATO` (`lib/education-context.ts:2`).
- **La dedup** (`lib/question-dedup.ts`):
  - la firma léxica (`:14`, `:22`);
  - la numérica, por tema (`:55`);
  - la de plantilla (`:114`, `:140`).

  Hoy solo actúan dentro de una corrida y contra las `previousQuestions` que manda el navegador (`lib/quiz-generation.ts:1151`).
- **El «Banco» de la docente no sirve de base.**
  - Es una vista por docente derivada de `teacher_quizzes.questions` (`lib/banco-server.ts:15-28`), más las copias de `banco_guardadas` (061).
  - No tiene programa compartido, ni instituto, ni alumnos a los que no repetirles.
  - Se reusa solo la idea de la huella (`lib/banco-huella.ts:11-15`) y el molde de la 061 (C262).
- **`programas_compartidos`** (071) tiene `institucion_id` nullable desde la 074, así que cada programa es de a lo sumo un instituto. El temario es JSONB y `validarTemario` **renumera los ids** (`u-1`, `u-1-t-1`) cada vez que se edita (`lib/programas-compartidos.ts:83-110`). Por eso la clave del tema no puede ser el id (C263).
- **`ai_usage_log`** (016) pide `user_id NOT NULL` (`scripts/016-ai-usage-log.sql:23`). Los cubos van en `AI_BUCKETS` (`lib/ai-rate-limit.ts:25-36`). El pozo global y el de invitados miran las 24 horas (`lib/ai-usage.ts:134-141`).

### COM2a · La 080 y la capa de datos del banco (C262, C263, C270)

**Decisión.** La migración **080**, aditiva e idempotente. Las tres tablas están en el ADR:
- `banco_programa_preguntas`: una fila por pregunta, por programa y por tema, por nombre normalizado. `UNIQUE (programa_id, huella)`;
- `banco_programa_servidas`: qué le salió a cada alumno. La PK es `(user_id, pregunta_id)`, con `ON DELETE CASCADE` en las dos;
- `banco_programa_lotes`: cada armado, con lo estimado, el tope, lo gastado y el estado. Un solo lote `corriendo` por programa, con un índice único parcial.

**La válvula:** `tieneLa080()` en `lib/programas-compartidos-banco-server.ts`, con `esFaltaDeMigracion`. Sin la 080, todo devuelve «no hay banco» y la app hace lo de hoy.

**Funciones del servidor:**
- `stockDelPrograma(programaId)`, con las activas por tema;
- `preguntasDelTema(programaId, temaClave)`;
- `servidasDe(userId, programaId)`;
- `marcarServidas(userId, ids)`;
- `sumarAlBanco(programaId, preguntas, origen)`, que es idempotente por huella y aplica la dedup del tema antes de insertar;
- `retirar(id, motivo)`.

**Funciones puras** en `lib/programas-compartidos-banco.ts`:
- `claveDeTema(nombre)` = `normalizeQuestionText(nombre)`;
- `temasDelPrograma(temario)`;
- `aptaParaElBanco(pregunta)`: pasa BW0 (`problemaDeFormato` nulo), los validadores de tipo de hoy y no tiene `avisosDeClave` (`lib/avisos-de-clave.ts:15`).

**Archivos:**
- `scripts/080-banco-del-programa.sql` y `scripts/run-migration-080.ts`, con el molde de la 079 y `db-target`;
- `lib/programas-compartidos-banco.ts` y `lib/programas-compartidos-banco-server.ts`, con sus tests;
- `tests/migrations.test.ts`, solo si hace falta listarla;
- `scripts/qa/limpiar-staging.ts`, para que conozca el prefijo `stg-com2-` de los lotes y las servidas de prueba.

**Aceptación** (rojo sin el arreglo):
1. `tests/migrations.test.ts` acepta la 080, sin duplicados ni huecos nuevos.
2. La SQL se puede correr dos veces sin error. Un test lee el archivo y exige `IF NOT EXISTS` en todo y ningún `DROP` ni `ALTER ... DROP`.
3. Con `esFaltaDeMigracion` simulado, cada función devuelve vacío o `false`, sin lanzar.
4. `sumarAlBanco`:
   - la misma pregunta dos veces deja una fila;
   - una con la misma firma numérica en el mismo tema no entra;
   - una con «subrayada» en la consigna no entra;
   - una con aviso de clave no entra.
5. `claveDeTema('Límite de una función ')` = `claveDeTema('limite de una funcion')`.
6. `aptaParaElBanco` usa las mismas funciones que la generación: un test de fuente exige que importe `problemaDeFormato` y no copie la regla.

**e2e:** no lleva, porque es la capa de datos. La 080 se corre en staging antes de COM2d.

### COM2b · Elegir del banco, función pura (C264, C265)

**Decisión.** `elegirDelBanco({ stock, servidas, previas, temas, cantidad, tipos })` devuelve `{ ok: true, preguntas }` o `{ ok: false, agotados: temaClave[] }`.
- Reparte `cantidad` entre los temas pedidos de a uno, en ronda. Dentro de cada tema prefiere los tipos de `tipos`, que son los que tildó la alumna o la mezcla de la materia (`lib/autodidacta.ts:441-446`). Si no alcanzan, completa con otros tipos de la mezcla, nunca con uno fuera de ella.
- Saca:
  - lo que ya le salió a ella (`servidas`);
  - lo que se repite con `previas`, las `previousQuestions` del navegador, por firma léxica, firma numérica del tema o plantilla (`lib/question-dedup.ts`);
  - lo que hoy no pasa `aptaParaElBanco`.
- Ancla cada pregunta al tema **de la materia de la alumna**, por nombre normalizado y con su `id` de la copia, y la baraja y numera como la generación (`shuffleAndRenumber`).
- **Todo o nada** (C264): si un solo tema no alcanza, devuelve `agotados`, y la práctica se genera entera (COM2d). Así nunca sale una práctica más corta de lo pedido.

**Archivos:**
- `lib/programas-compartidos-banco.ts` y su test, en el mismo archivo que COM2a (puro). El que entregue primero lo crea y el segundo hace el merge.
- Si `shuffleAndRenumber` y `anclarTema` no se exportan de `lib/quiz-generation.ts`, se exportan sin cambiarles la conducta. Eso pide un test de caracterización antes del cambio.

**Aceptación** (rojo sin el arreglo):
1. Con 12 preguntas por tema y dos temas, 10 pedidas dan 5 y 5.
   - Una segunda vuelta, con esas 10 como servidas, da otras 10 sin repetir.
   - Una tercera da `agotados` con los dos temas.
2. Una pregunta del banco igual, por firma léxica, a una de `previas` no sale.
3. Con `tipos = ['true_false']` y solo 2 de ese tipo en el tema, completa con otros tipos de la mezcla. Con un tipo fuera de la mezcla en el stock, ése no sale nunca.
4. El tema del banco «Límites indeterminados» se ancla al `id` que tiene ese tema en la copia de la alumna, aunque los ids del programa se hayan renumerado.
5. Una pregunta del stock que hoy falla BW0 no sale, aunque esté activa.
6. Es determinística con una semilla inyectada, para que los tests sean estables.

**e2e:** no lleva, porque es puro.

### COM2c · Armar el banco: la estimación y el script (C266, C268)

**Decisión.**
- `estimarCostoDelBanco({ temas, porTema, costos })`, pura, en `lib/programas-compartidos-banco.ts`:
  - generaciones = ⌈⌈temas × porTema ÷ 10⌉ × 1,5⌉. El 1,5 cubre el descarte del verificador, la dedup del tema y BW0;
  - USD = generaciones × (generación + verificaciones por generación × verificador), con mediana y p90.

  Los costos salen de `costosDeFilas` (`lib/capacidad-del-piloto.ts:169`) sobre `CONSULTA_DE_COSTOS`, la misma lectura de solo lectura de CX4. Sin filas, salen de la tarifa de `MODEL_PRICING_USD_PER_MTOK` con tokens estimados, marcados «sin medir».
- **Por tema: 15 preguntas** (`PREGUNTAS_POR_TEMA_DEL_BANCO`, una constante y no un precio).
- `scripts/armar-banco-del-programa.ts`:
  - va a **staging por defecto**, con `db-target`;
  - `--programa=<id o slug>` y `--unidad=<n>`: el lote es **una unidad**;
  - `--estimar` imprime la estimación **sin IA y sin escribir**;
  - `--real --max-usd=<n>` son **los dos obligatorios** para llamar a la IA;
  - se niega si `generar_cuestionario` o `verificar_pregunta` resuelven a Google;
  - corta cuando lo gastado, por los tokens y `MODEL_PRICING_USD_PER_MTOK`, llega al tope, y deja el lote `cortado` con lo que ya entró;
  - genera con `generateQuiz` y el verificador en `soloVerificadas`, tema por tema;
  - pasa como `previousQuestions` las del banco de ese tema, que el modelo no repita;
  - lo que sale va por `sumarAlBanco(..., 'lote')`.
- **El gasto se anota** en `ai_usage_log` con un cubo nuevo, `banco_programa`, para la generación y para el verificador del banco. Así no se mezcla con la razón de verificaciones por práctica de CX4 y `/admin/ai-usage` lo muestra en su línea (C268).
  - El `user_id` es el admin ficticio de staging (`scripts/qa/admin-de-prueba-staging.ts`) o, en el botón (COM2g), el admin que lo pide.
  - **Cuenta en el pozo global y no en el de invitados**, porque no es un invitado.
- `banco_programa_lotes` guarda lo estimado, el tope, lo gastado, las preguntas nuevas y las descartadas.

**Archivos:**
- `lib/programas-compartidos-banco.ts`, para la estimación, y su test;
- `scripts/armar-banco-del-programa.ts` y un `scripts/armar-banco-del-programa.test.ts`, con la lógica de argumentos y el corte por tope, con la IA simulada;
- `lib/ai-rate-limit.ts`: solo `banco_programa` en `AI_BUCKETS` y su límite. El admin lo saltea y el tope real es el del lote;
- `lib/ai-usage.ts`, solo si el dashboard necesita la etiqueta;
- `components/admin/gasto-ia.tsx`, solo para la etiqueta del cubo, si la lista es cerrada.

**Aceptación** (rojo sin el arreglo):
1. `estimarCostoDelBanco({ temas: 16, porTema: 15, costos: CX4 })` da 36 generaciones, USD 0,96 de mediana y 1,61 de p90, con los costos de CX4 en el test.
2. Sin `--real`, o sin `--max-usd`, el script no construye ningún modelo: un test con el `modeloPara` espiado.
3. Con el uso resolviendo a `google/...`, sale con error antes de la primera llamada.
4. Con la IA simulada que cobra USD 0,4 por llamada y `--max-usd=1`:
   - corta en la tercera;
   - el lote queda `cortado`, con `gastado_usd` ≥ 1 y < 1,4;
   - y entra lo que ya se había verificado.
5. Las filas de `ai_usage_log` del script llevan `endpoint = 'banco_programa'` e `is_guest = false`.
6. **Smoke en staging, sin IA:** `--estimar --programa=demoanali1` imprime los 9 temas, el estimado y «no escribe nada». Las filas de `ai_usage_log` y de `banco_programa_lotes` antes y después son iguales.

**e2e:** no lleva, porque es un script. La corrida con IA real es de COM2h.

### COM2d · La práctica gratis sale del banco (C264, C265, C267)

**Decisión.** En `app/api/generate-quiz/route.ts`, después de resolver `autodidacta` (`:146-162`) y **antes** de `guardAiCall` (`:166`), una sola decisión pura, `fuenteDeLaPractica`, que da `'banco'` o `'generar'`.
- Da `'banco'` si se cumple todo esto:
  - `MAESTRIA_BANCO_DEL_PROGRAMA=1`;
  - está la 080;
  - la materia personal tiene `programa_compartido_id` y ese programa tiene `institucion_id`;
  - el tipo es `practica` o `diagnostico`. El simulacro y el TP generan como siempre;
  - quien pide es el invitado del portal, o una cuenta **sin pase vigente** en esa materia.
- Con `'banco'` y un `elegirDelBanco` que da `ok`, se sirve del banco y **no se llama a `guardAiCall`**. Lo que no cambia:
  - **El mismo contrato.** El stream manda `inicio` con el `cobro` firmado si es diagnóstico (CQ1, `:312-313`), una `pregunta` por cada una, en el orden de los índices, y `fin`. El camino sin stream devuelve `{ questions }`. La pantalla no cambia.
  - `registrarUso`, como hoy: al salir la primera pregunta de una práctica (CC1, `:335-341`) y nunca en el diagnóstico.
  - `marcarServidas` de las que salieron.
  - **Ningún texto nuevo para la alumna** (C265).
- Con `agotados`, la práctica **se genera entera** por el camino de siempre (guard, cubo `autodidacta`, tope por invitado, pozo). Además:
  - las `previousQuestions` suman las del banco de esos temas que ya le salieron a ella, hasta 40, que el modelo no repita;
  - cada pregunta emitida sin `sinVerificar` y con `soloVerificadas` prendido va a `sumarAlBanco(..., 'reposicion')`, con el tema **del temario del programa en el servidor** (si no coincide, no entra) (C267);
  - no se espera la escritura del banco para responder. Se espera antes del `fin`, como las anotaciones del verificador, y si falla, se captura sin datos de la alumna.
- Si la lectura del banco falla, se genera como hoy y se captura el error. Nunca un 500 por el banco.
- **La siembra de prueba**, sin IA:
  - `scripts/seed-staging-banco-demo.ts` (solo staging, idempotente, con el prefijo de lote `stg-com2-`) carga `qa-fixtures/banco-demo/probabilidad.json`: 12 preguntas ficticias escritas a mano para cada tema de la unidad 1 de «Probabilidad y Estadística» del Instituto Demo (`demoprobab`: «Medidas de tendencia central» y «Medidas de dispersión»);
  - un test pasa la fixture por `aptaParaElBanco` y por los validadores de tipo.

**Archivos:**
- `app/api/generate-quiz/route.ts` y un test nuevo, `app/api/generate-quiz/route.banco.test.ts`;
- `lib/programas-compartidos-banco.ts` (`fuenteDeLaPractica`) y `lib/programas-compartidos-banco-server.ts`;
- `lib/autodidacta-server.ts`, solo si hace falta exponer «pase vigente» sin cambiar `accesoParaGenerar`;
- `scripts/seed-staging-banco-demo.ts` y `qa-fixtures/banco-demo/probabilidad.json`;
- el e2e nuevo `e2e/com2-practica-del-banco.spec.ts`.

**Aceptación** (los tests 1 a 5 dan rojo sin el arreglo):
1. `fuenteDeLaPractica`:
   - da `'generar'` sin la variable, sin la 080, sin programa, con un programa sin instituto, con el simulacro y con pase vigente;
   - da `'banco'` para el invitado del portal y para una cuenta sin pase, en práctica y en diagnóstico.
2. Ruta con banco suficiente (`generateQuiz` y `guardAiCall` espiados):
   - no se llama a ninguno de los dos;
   - el stream es `inicio`, 10 `pregunta` y `fin`;
   - las preguntas son del stock y están ancladas a los temas de la materia;
   - `registrarUso` se llama una vez en la práctica y ninguna en el diagnóstico;
   - el diagnóstico lleva el `cobro` en `inicio`;
   - `marcarServidas` recibe los 10 ids.
3. Ruta con un tema agotado:
   - se llama a `guardAiCall` con `autodidacta` y a `generateQuiz` con `soloVerificadas`;
   - las preguntas emitidas van a `sumarAlBanco` con `'reposicion'`;
   - una que sale con `sinVerificar` no va;
   - una con un tema que no está en el temario del servidor no va.
4. Con la lectura del banco lanzando, la práctica se genera como hoy y no da 500.
5. Un invitado con una materia que **no** es del portal sigue recibiendo el 403 de hoy, y la rama del banco no lo alcanza. Lo mismo pasa con una cuenta con pase: genera, con sus 402 y 403 de siempre.
6. `tests/` completo en verde. La guardia de CY3 (`lib/capacidad-del-piloto.test.ts`) sigue encontrando el `fetch` de `/api/generate-quiz`, porque el cliente no cambia.
7. **e2e `com2-practica-del-banco`**, a 390 y a 1280, en claro y en oscuro. Corre contra :3000 con `MAESTRIA_PORTAL_INSTITUCION=1` y `MAESTRIA_BANCO_DEL_PROGRAMA=1`, puestas por el lead al levantar el servidor, nunca en `.env.local`. Con la siembra de prueba y un invitado `stg-com2-<n>`:
   - entra al Instituto Demo, elige Probabilidad, practica la unidad 1 con 10 preguntas y todos los enunciados están en la fixture;
   - una segunda práctica de la unidad 1 trae 10 enunciados distintos de los primeros;
   - después de las dos, `ai_usage_log` no tiene ninguna fila de ese invitado con `endpoint = 'autodidacta'`. Lo consulta un helper del spec en staging, como `bw6-limpiar.ts`;
   - «Mi progreso» muestra los dos temas;
   - axe sin *serious* ni *critical* y sin desborde;
   - la IA en 0. La tercera práctica, la que agotaría, **no** se corre en el e2e: la cubre el test 3.

   Además corren `bv-portal`, `bw2-elegir-que-practicar`, `cw3-repaso-en-el-portal` y `db4-axe-del-portal`, sin la variable del banco, para ver que todo sigue igual.

### COM2e · Lo que le salió sigue a la alumna cuando entra con Google o se une (C270)

**Problema** (verificado):
- Al entrar con Google, las materias del invitado pasan a la cuenta con `traspasarMateriasPersonales` (`lib/destinatario-server.ts:181`).
- La unión de BS0b, con `consultasDeUnion`, está en `lib/links-personales-server.ts:270`.
- Si `banco_programa_servidas` se queda con el id del invitado, la cuenta vuelve a ver las mismas preguntas.

**Decisión.**
- En los dos traspasos, las servidas pasan a la cuenta con `INSERT ... SELECT ... ON CONFLICT DO NOTHING` y después el `DELETE` del invitado, en la misma transacción que ya usan.
- Sin la 080, no hace nada: tiene su válvula.

**Archivos:** `lib/destinatario-server.ts`, `lib/links-personales-server.ts` y sus tests.

**Aceptación** (rojo sin el arreglo):
1. Después de traspasar, las servidas del invitado son de la cuenta. Si las dos ya tenían la misma pregunta, queda una sola fila.
2. Sin la 080, el traspaso de hoy no cambia y no lanza.
3. Un test de fuente exige que las dos funciones nombren `banco_programa_servidas`.

**e2e:** `cz1-compu-compartida` y `bv-portal`, para ver que el traspaso de hoy sigue igual. No hay un e2e propio: entrar con Google en staging no se automatiza.

### COM2f · El pase también suma al banco (C267)

**Decisión.**
- La práctica **con pase** de una materia cuyo programa tiene instituto sigue generando personalizada, con los temas flojos, como hoy.
- Con la variable prendida, cada pregunta emitida verificada va a `sumarAlBanco(..., 'pase')`.
- **Solo si el pedido no trae texto libre del navegador**: `pedagogyContext` vacío (`lib/quiz-generation.ts:1253`) y `subject` igual al nombre de la materia de la base.
- El tema tiene que salir del temario del programa en el servidor, como en la reposición.
- No cambia nada de lo que ve la alumna con pase, ni lo que cuesta.

**Archivos:** `app/api/generate-quiz/route.ts`, `app/api/generate-quiz/route.banco.test.ts` y `lib/programas-compartidos-banco.ts`.

**Aceptación** (rojo sin el arreglo):
1. Con pase y sin texto libre, las emitidas verificadas van a `sumarAlBanco` con `'pase'`.
2. Con `pedagogyContext` lleno, o con un `subject` distinto, no va ninguna.
3. Con la variable apagada, no va ninguna.
4. Las preguntas que ve la alumna son las mismas con y sin la suma: el mismo stream, comparado.

**e2e:** no lleva. Un pase en staging pide Mercado Pago `TEST-` (BQ1, bloqueado). Lo cubre el test de la ruta.

### COM2g · «Banco de preguntas» en `/admin/programas` (C266)

**Decisión.** En la página del programa (`app/admin/programas/[clave]/page.tsx`), si el programa tiene instituto, están la 080 y `MAESTRIA_BANCO_DEL_PROGRAMA=1`, aparece una sección nueva, `components/admin/banco-del-programa.tsx`:
- **El stock por unidad y tema**: cuántas activas, cuántas retiradas y cuántas quedaron sin tema porque se renombró en el temario.
- **«Armar banco» por unidad**, solo si está `MAESTRIA_BANCO_TOPE_USD_POR_LOTE`:
  - abre un diálogo con el **costo estimado** (mediana y p90, de `estimarCostoDelBanco`), el tope del lote y lo gastado hoy en el pozo global;
  - **nada se gasta hasta «Confirmar»**;
  - la API es `POST /api/admin/programas/[clave]/banco`, con `{ unidad, estimadoVisto }`. Solo la usa el admin: lo exige el proxy y además `isAdminEmail` en la ruta;
  - el lote corre con el mismo código del script, con el tope de la variable, `maxDuration = 300` y un plazo interno de 240 s;
  - si no termina, queda `cortado` y el botón dice cuánto falta;
  - un segundo clic con otro lote del mismo programa `corriendo` da 409, por el índice único de la 080.
- **«Retirar»** cada pregunta, en una lista por tema, con la clave a la vista. Se usa para la que reporte una alumna o la que el admin vea mal.
- **Los textos nuevos** van en `lib/textos.ts` como `BANCO_DEL_PROGRAMA`, marcados **Borrador (COM2g)**, para que Mauro los apruebe.

**Archivos:**
- `app/admin/programas/[clave]/page.tsx` y su test;
- `components/admin/banco-del-programa.tsx` y su test;
- `app/api/admin/programas/[clave]/banco/route.ts` y su test;
- `lib/programas-compartidos-banco-server.ts`, con la función de armar un lote, compartida con el script;
- `lib/textos.ts`, solo el bloque nuevo;
- `tests/sistema-de-diseno.test.ts`, si exige listar la pantalla nueva;
- el e2e nuevo `e2e/com2g-banco-en-admin.spec.ts`.

**Aceptación** (rojo sin el arreglo):
1. Sin la variable del tope, la sección muestra el stock y no muestra el botón. Sin la variable del banco, o sin la 080, la sección no aparece.
2. La ruta:
   - da 403 si no sos admin;
   - da 409 con un lote `corriendo`;
   - da 400 si `estimadoVisto` falta.
   - Con la IA simulada, corta en el tope de la variable y anota `banco_programa` en `ai_usage_log`.
3. El diálogo muestra el estimado antes de llamar a nada. «Cancelar» no hace ningún pedido: un test con `fetch` espiado.
4. «Retirar» pasa la pregunta a `retirada`, y `elegirDelBanco` ya no la elige.
5. `tests/sistema-de-diseno.test.ts`: tokens y Framer Motion con `useReducedMotion`, sin literales.
6. **e2e `com2g-banco-en-admin`**, con el admin ficticio de `/sign-in/dev`, a 1280 y a 390, con la siembra de COM2d:
   - el stock de la unidad 1 de Probabilidad dice 12 y 12;
   - «Armar banco» de la unidad 2 abre el diálogo con un estimado mayor que 0, y «Cancelar» lo cierra sin ninguna fila nueva en `banco_programa_lotes`;
   - «Retirar» una pregunta de la siembra la saca del stock, y se vuelve a activar al limpiar;
   - axe sin *serious* ni *critical*;
   - la IA en 0: el e2e **nunca** toca «Confirmar».

### COM2h · Medición: el costo por alumno gratis, antes y después (C269)

**La regla se escribe antes de medir, y no se cambia después de ver los números.**

- **Dónde.** Staging, Instituto Demo. Dos programas: «Análisis Matemático I» (`demoanali1`, 9 temas, cuantitativo) y «Ciencias Sociales y su Didáctica» (`democssoc`, 7 temas, conceptual).
  - Servidor: `scripts/qa/dev-staging-claude.sh` en :3000, con `MAESTRIA_PORTAL_INSTITUCION=1`.
  - Modelos: Haiku para generar y Sonnet para verificar. **Gemini: 0.**
- **Qué es un alumno gratis.** Un invitado del portal que en un mes hace, por materia:
  - 1 diagnóstico;
  - 4 prácticas de 10 preguntas: la unidad 1, la unidad 2, la unidad 3 y «lo flojo», que son los 3 temas con menos aciertos de su diagnóstico.

  Son los números de COM5. Los recorre un spec, `e2e/com2h-medir-costo.spec.ts`, que responde siempre la primera opción, para que sea reproducible.
- **El costo de un alumno.** La suma de `estimated_cost_usd` de **todas** sus filas de `ai_usage_log`: generación, verificador, corrección y pista.
- **Antes**, con `MAESTRIA_BANCO_DEL_PROGRAMA` sin poner: 1 invitado por materia (`stg-com2h-antes-<n>`), 10 sesiones en total. Tope: **USD 0,6**.
- **El banco**, con la variable prendida: `scripts/armar-banco-del-programa.ts --real --max-usd=2.5` para las 6 unidades de los dos programas, a 15 por tema (16 temas, 240 preguntas). Primero, un lote de una sola unidad como prueba. El costo del banco de cada materia es la suma de sus lotes en `banco_programa_lotes.gastado_usd`, que se cruza con `ai_usage_log`.
- **Después**:
  - 2 invitados por materia (`stg-com2h-despues-<n>`), con las mismas 10 sesiones cada uno;
  - más 1 invitado «intenso» que hace 3 prácticas de 10 de un **solo** tema, para forzar al menos una reposición.

  Tope: **USD 0,4**.
- **Costo por alumno gratis por materia por mes:**
  - antes = el promedio, entre los invitados, de su costo en las 5 sesiones de la materia;
  - después = lo directo, que es el mismo promedio sin el intenso, más lo amortizado: el costo del banco de la materia ÷ A, con **A = 30 alumnos por materia por mes**, que es un curso. También se informa con A = 10 y A = 90;
  - la reposición se informa aparte: lo que costó el intenso y cuántas preguntas sumó.
- **Pasa si:**
  - con A = 30, después ≤ **25 %** de antes;
  - y lo directo de después ≤ **10 %** de antes.

  Si no pasa, se informa y **no se ajusta nada en esta tanda**.
- **Lo que también se anota:**
  - tiempo hasta la primera pregunta, con banco y sin banco;
  - preguntas descartadas por lote: «mal», dedup y BW0;
  - las claves de 20 preguntas del banco al azar, revisadas a mano por qa contra la explicación.
- **El tope de gasto de COM2h es USD 3,5**: 0,6 de antes, 2,5 del banco y 0,4 de después. Si una parte se pasa, se corta ahí y no se toma de otra.
- **La salida** va en `docs/calidad/com2-costo-por-alumno-2026-12-2x.md`, con las consultas de solo lectura y los números. La limpieza borra los invitados `stg-com2h-` y deja el banco armado para las pruebas siguientes.

**Lo esperado, que no está medido:**
- antes: USD 0,13 de mediana y 0,22 de p90 (5 × 0,0267 y 5 × 0,0447);
- banco de Análisis: ⌈⌈9 × 15 ÷ 10⌉ × 1,5⌉ = ⌈14 × 1,5⌉ = 21 generaciones, USD 0,56 a 0,94, que con A = 30 da 0,019 a 0,031 por alumno;
- después: unos USD 0,02 a 0,03 con A = 30, alrededor del 15 % de antes, más lo poco de la corrección y las pistas.

  El primer mes es el que más cuesta: después, el banco ya está y solo se pagan las reposiciones.

---

## Orden

1. **COM1a y COM1b** van primero y juntos, porque son P0 antes de los links: comparten `lib/tope-de-escrituras.ts`, un programador y una rama. Se integran a `tanda-com/integracion` apenas pasan, sin esperar a COM2.
2. En paralelo con COM1:
   - **COM2a**, la 080 y los datos;
   - **COM2b**, puro. Comparte `lib/programas-compartidos-banco.ts` con COM2a: COM2a crea el archivo y COM2b agrega su función en otra rama, con merge.
3. Después de COM2a:
   - **COM2c**, la estimación y el script;
   - **COM2d**, que necesita COM2a y COM2b y la 080 corrida en staging.
4. Después de COM2d:
   - **COM2e**;
   - **COM2f**, que toca la misma ruta que COM2d: va después, en serie.
5. **COM2g**, después de COM2c, porque usa la función de armar un lote.
6. **COM2h** va al final, con todo integrado: IA real, lead y qa.
7. La suite completa, `tsc` y el build sobre `tanda-com/integracion`. Después, el merge a `loop7/pre`.

**Tamaños:**
- COM1a: S;
- COM1b: XS;
- COM2a: M;
- COM2b: M;
- COM2c: M;
- COM2d: L;
- COM2e: S;
- COM2f: S;
- COM2g: M;
- COM2h: M, unas 3 horas con la IA.

## Fuera de esta tanda

- **El TP del portal sigue generando.** No es del básico gratis de Mauro. Su tope es de COM5.
- **El reporte de una alumna no retira sola la pregunta del banco.** El reporte guarda el `question_id` renumerado (`lib/reportes-server.ts:53-58`). Para atarlo a la fila del banco hay que tocar el reporte, que comparten todas las prácticas. Por ahora el admin la retira a mano (COM2g).
- **Que la docente del instituto vea el banco** de su materia. Es la segunda etapa institucional.
- **Mezclar en una práctica preguntas del banco y generadas** (C264).
- **`escrituras-sin-cuenta`** (300 por minuto por IP). Solo corta si 30 practican con 8 cortas en el mismo minuto (CY3), y no cambia.
- **Las filas `pending` de `ai_usage_log`** (LS240). Siguen esperando el OK de Mauro, y entran en el margen de 1,1 del pozo.
- **Armar el banco de los programas reales en producción.** Es de Mauro (abajo).

## Decisiones del consejo

| # | Tema | Opciones | Qué se eligió y por qué | Ganó | Perdió | Cómo se vuelve atrás |
|---|---|---|---|---|---|---|
| C258 | Subir las altas solo para un portal activo | (a) subir la regla del proxy, porque la ruta no escribe sin el portal prendido; (b) un tope en la ruta que lea la base; (c) una variable de entorno con el número | **(a), con una constante.** El proxy no lee la base, y la (b) necesita guardar la IP, que es una migración y un dato personal. La ruta ya da el 404 sin escribir, así que la regla solo actúa donde el portal está prendido. Es una línea de código, sin variable que olvidar | ingeniería, riesgo | producto, que quería la variable para ajustarlo sin deploy | `git revert` |
| C259 | El valor | 100 / 120 / 150 / 200 | **150.** 90 del curso, un 10 % que vuelve a entrar y otro curso de 30 en la misma hora. El gasto lo sigue acotando el pozo | producto, ux | riesgo, que pedía 120 | `git revert` |
| C260 | El link del curso dentro de COM1 | dejarlo en «Para Mauro» / subirlo a 200 | **200.** Es el mismo caso que escribió Mauro, un curso de 90 en la primera hora, y hoy un curso de 30 ya queda a una vista. El riesgo es de carga y no de seguridad (256 bits) | ux, producto | riesgo, que prefería esperar a Mauro | `git revert`, que devuelve las tres expectativas sustituidas |
| C261 | El pozo de invitados | cambiar el valor por defecto del código / recomendar el de Vercel | **Recomendar, sin tocar el código:** 10 hasta que COM2 esté prendido y después 6, con el global en 20. Lo dijo Mauro: si cambia, es una variable | riesgo | — | Mauro cambia la variable |
| C262 | La base del banco | (a) el Banco de la docente; (b) tablas nuevas por programa | **(b).** El Banco de la docente es una vista por docente derivada de `teacher_quizzes`, sin programa ni alumnos, y el equipo B lo está recorriendo. Se reusan sin cambios la huella y la dedup | ingeniería, riesgo | producto, que quería que la docente lo viera ya | se apaga la variable; la 080 es aditiva |
| C263 | La clave del tema | el id del temario / el nombre normalizado | **El nombre.** `validarTemario` renumera los ids cada vez que se edita, y la copia de la alumna puede tener los ids viejos. Si se renombra un tema, sus preguntas quedan sin tema: el admin lo ve y se reponen | ingeniería | ux, que temía las preguntas huérfanas (mitigado en COM2g) | `git revert` |
| C264 | Qué pasa si se agota un tema | (a) generar la práctica entera y sumarla al banco; (b) completar lo que falta y mezclar | **(a).** La (b) obliga a coser el stream del banco con el de la generación (índices, `inicio.total`, el cobro). La (a) llena el banco más rápido para la próxima alumna | ingeniería, riesgo | producto, porque la (b) ahorra más | `git revert` |
| C265 | A quién le sirve el banco | solo al invitado / al invitado y a la cuenta sin pase / a todos | **Al invitado del portal y a la cuenta sin pase**, en la práctica y en el diagnóstico. El simulacro, el TP y el pase siguen generando. Sin textos nuevos para la alumna | producto, ux | riesgo, que quería empezar solo con invitados | se apaga la variable |
| C266 | Cómo se arma | solo el script / el script y un botón del admin | **Los dos.** El script va primero y en staging. El botón muestra el estimado antes de confirmar y tiene el tope por lote de una variable: sin la variable, no hay botón. Mauro lo necesita para producción sin correr scripts | producto, riesgo | ingeniería, que quería solo el script | se saca la variable del tope |
| C267 | Qué entra al banco | todo lo emitido / lo verificado y limpio | **Lo verificado** (ok o no_aplica, nunca sin_verificar), con BW0, sin aviso de clave, con el tema del temario del servidor y sin texto libre del navegador. El banco multiplica una pregunta mala por cada alumna que la ve | riesgo | producto, porque entran menos | `git revert` |
| C268 | Dónde se anota el gasto del banco | `quiz_generation` / un cubo propio | **El cubo propio `banco_programa`**, en el pozo global y no en el de invitados. No falsea la razón de verificaciones por práctica de CX4, y se ve aparte | ingeniería | — | `git revert` |
| C269 | La medición | (a) estimar con CX4; (b) medir con IA real y una regla escrita | **(b)**, con A = 30, umbrales de 25 % y 10 % y tope de USD 3,5, escritos antes. Si no pasa, se informa y no se ajusta | riesgo, ingeniería | producto, por el gasto | — |
| C270 | El no repetir por alumna | derivar lo visto de los resultados / una tabla de servidas | **La tabla.** Los resultados guardan preguntas barajadas y sin id del banco. Es la única tabla con `user_id`: sin texto, con `ON DELETE CASCADE` y con traspaso (COM2e) | ingeniería | riesgo, que no quería otra tabla con personas | se apaga la variable |
| C271 | Los reportes | retirar sola la pregunta reportada / a mano | **A mano** en COM2g. Atar el reporte al banco toca `lib/reportes-server.ts`, que comparten todas las prácticas | riesgo | ux | — |
| C272 | El orden | COM2 primero porque es lo económico / COM1 primero | **COM1 primero y apenas pasa a la integración.** Es lo único que hace falta antes de mandar los links. COM2a y COM2b arrancan en paralelo | producto, riesgo | — | — |

## Para Mauro

- **COM1, antes de mandar los links:**
  - mergear cuando quieras: no hay migración ni variable;
  - **el pozo:** `AI_GUEST_DAILY_BUDGET_USD=10` y `AI_DAILY_BUDGET_USD` en 20 o más, con el cálculo de arriba. Volver a 6 cuando COM2 esté prendido. Es tu decisión;
  - si preferís que las docentes escalonen los cursos, que es la opción 5 de CX4, COM1 sigue sirviendo igual.
- **COM2, cuando esté integrado:**
  - la **080 en producción**, en orden después de la 075 a la 079, que siguen pendientes;
  - `MAESTRIA_BANCO_DEL_PROGRAMA=1` y `MAESTRIA_BANCO_TOPE_USD_POR_LOTE`, con un ejemplo de 1 por lote;
  - armar el banco de los programas reales desde `/admin/programas`, unidad por unidad, con el costo a la vista. Con unos 10 temas por programa (23 generaciones), cada programa sale entre USD 0,6 y 1,0, una sola vez, con los costos de staging. En producción depende del modelo que genera, que el repo no ve: el estimado del botón lo lee de `ai_usage_log`;
  - aprobar los textos Borrador de `BANCO_DEL_PROGRAMA`, que son solo del admin.
- **El costo de COM2 en staging** queda anotado en el informe, con un tope de USD 3,5 de Claude y Gemini en 0.
- **Tu análisis de los $800** por alumno por materia por mes no está en el repo. Con los costos de CX4, 5 sesiones salen entre USD 0,13 y 0,22. Si tu cuenta supone más prácticas o el TP, COM2h lo va a mostrar.

---

## Esbozo de COM3 a COM8

Una línea por ítem: qué necesita y qué es tuyo. No arrancan hasta que COM1 y COM2 estén integrados. Cada uno lleva su plan con este formato antes de empezar.

| Ítem | Qué necesita | Qué es de Mauro |
|---|---|---|
| **COM3** · Descuento del instituto | La variable `MAESTRIA_DESCUENTO_INSTITUTO_PCT`, global, que se aplica a quien entra por un portal activo o con un código del instituto. El `jsonb` que ya existe (`instituciones.carreras`, 074) es la lista de carreras y no sirve para guardar un porcentaje: un campo por instituto pide una migración (081) y queda para cuando haya un segundo instituto. Texto «Beneficio para estudiantes de tu instituto: {n} % off», que es tuyo, con el número de la variable | el porcentaje |
| **COM4** · Los tres pases | Los precios de lista `MAESTRIA_PRECIO_PASE_MESA_MATERIA`, `MAESTRIA_PRECIO_PASE_MESA_TODAS` y `MAESTRIA_PRECIO_PASE_CUATRIMESTRAL`: sin la variable, el pase no se ofrece, como `precioPase` (`lib/planes.ts:105`). `MAESTRIA_PILOTO_GRATIS_HASTA`, con la fecha. La migración 081 (u 082), con el alcance del pase («todas las de esta mesa», «cuatrimestre») y su fecha límite, sobre el pase por materia de la 041. Textos Borrador de los pases. Anotar si Mercado Pago acepta dinero en cuenta y medios sin tarjeta, solo leyendo la documentación. La mayoría de edad al pagar ya existe (BO2) | los montos, la fecha de fin del piloto, las credenciales `TEST-` (BQ1) y las de producción |
| **COM5** · Tope del básico gratis | Variables apagadas: `MAESTRIA_BASICO_TOPE=1`, más `MAESTRIA_BASICO_DIAGNOSTICOS_POR_MES=1` y `MAESTRIA_BASICO_PRACTICAS_POR_MES=4`, que son cupos y por eso van en variables. Cuenta con `autodidacta_usos`, que ya existe, sin migración si alcanza con la ventana del mes. Texto Borrador al llegar al tope, con el pase con descuento. Pone también el tope del TP del portal | prenderlo cuando termine el piloto, y los cupos |
| **COM6** · «¿Cómo te fue en la mesa?» en el portal | Reusar la pregunta de «Me preparo solo» y las opiniones de la 072. El portal no tiene fecha de examen (`fechaExamen: null`, `app/api/i/[slug]/materias/route.ts:43`): pide la fecha de la mesa por programa, con la migración 08x, o una variable por turno de mesa. Textos que ya existen, más uno Borrador si cambia el disparador | las fechas de las mesas |
| **COM7** · Informe del piloto para el instituto | La lectura de CU1 (`lib/lectura-del-piloto.ts`) más COM6. Una página imprimible en `/admin/instituciones/[id]/informe`, con el mínimo de 3, por materia y sin nombres. Sin migración. Textos Borrador | si hace falta un texto legal, aunque sean agregados sin nombres |
| **COM8** · Aviso cuando se publica la materia pedida (BW1b) | Una migración para el tipo de mail nuevo y el consentimiento del pedido (08x). Mandarlo solo si dejó el email y aceptó. Detrás de una variable apagada. Textos Borrador del mail | el texto de privacidad, prender el envío a personas reales y la variable |
