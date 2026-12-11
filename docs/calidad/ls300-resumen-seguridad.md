# LS300 · Resumen de la ronda de seguridad (LS263 a LS299)

Fecha: 11/12/2026. Para Mauro. Se lee en 5 minutos: primero qué se arregló, después qué tenés que decidir, al final qué revisar antes de publicar.

Cómo leer la columna «Dónde»: **loop4** = ya está en `loop4/integracion`. Una rama `ls/...` = todavía no entró (leé el commit en esa rama). Los detalles están en `docs/calidad/ls279-misconceptions.md` (en loop4) y en `ls289-abuso-y-costo.md`, `ls290-privacidad.md` y `ls293-links-compartidos.md` (en sus ramas `ls/ls289-abuso-y-costo`, `ls/ls290-privacidad`, `ls/ls293-links-compartidos`).

Gravedad: **alta** = plata, sesiones o datos de otras personas. **Media** = costo, privacidad menor o un abuso que exige cuenta. **Baja** = error visible o defensa en profundidad.

## 1. Bugs arreglados

| Ítem | Qué pasaba | Quién lo podía aprovechar | Gravedad | Dónde |
|---|---|---|---|---|
| LS285 | Si faltaba `AUTH_SECRET`, la sesión se firmaba con una clave escrita en el repo público. | Cualquiera: con esa clave podía fabricar la sesión de otra persona. | **Alta** (solo si faltaba la variable) | `ls/ls285-sesion-seguridad` (32f674a3, 59c307e1) |
| LS285 | El proxy no normalizaba la ruta: `//`, `%xx`, mayúsculas o `./` esquivaban el bloqueo de `/teacher` y `/api/teacher`. | Cualquiera sin cuenta o un alumno. | **Alta** (las rutas igual pedían sesión; era la primera barrera) | ídem |
| LS274 | Si fallaba acreditar el plan o el pase después de cobrar, el pago quedaba cobrado sin plan. El reintento podía acreditar dos veces. | Mercado Pago (reintentos) y mala suerte; sin atacante. | **Alta** (plata) | loop4 (920ec937, e6c3fe63) |
| LS278 | El filtro «sin respuestas» de la lista de alumnos del docente no se limitaba a sus propios alumnos. | Un docente con cuenta (a confirmar el alcance en el commit). | Media | loop4 (eccd21ad) |
| LS279b | Los errores frecuentes y sus pistas se mezclaban entre docentes con la misma materia. | Un docente veía lo del otro. | Media (privacidad) | `ls/ls279b-errores-por-docente` (fb4d10ea) |
| LS272 | Tope de intentos saltable con dos entregas a la vez; fechas inválidas que corrían de mes; nombre de grupo sin tope; el join anónimo devolvía detalles internos. | Alumno o invitado. | Media | loop4 (19e12ef1) |
| LS282 | Dos entregas a la vez quedaban con el mismo número de intento. | Alumno. | Baja | loop4 (58505129) |
| LS273 | Un docente podía guardar cuestionarios o materias gigantes (megabytes, cientos de unidades). | Docente con cuenta. | Media (costo y lentitud) | loop4 (289a1644, 37e08a75, 2d5530ae); e37b5f29 en `ls/ls273-docente-seguridad` |
| LS270 | «Me preparo solo»: una fecha de examen en 2099 daba un pase de décadas; una fecha imposible daba 500. | Alumno con cuenta. | Media | loop4 (e156b0d1, 1b3dfe2c, 5f1b593d) |
| LS280 | Las rutas de IA del alumno (explain-error, revancha, pista) no tenían tope de lo que manda el cliente. | Invitado o alumno. | Media (costo de IA) | `ls/ls280-alumno-ia-seguridad` (2a53d1b5) |
| LS289 | `generate-quiz`, `/guide`, regenerar y corregir-tipos aceptaban entradas sin tope. | Docente o alumno con cuenta. | Media (costo de IA) | `ls/ls289-abuso-y-costo` (bea8e53e) |
| LS286 | Un `.docx` «bomba» (se descomprime enorme); entidades numéricas fuera de rango rompían Word y Moodle; subidas vencidas sin borrar. | Docente o admin que sube un archivo. | Media | `ls/ls286-archivos-seguridad` (f4759290), `ls/ls286b-guide-recorta` (97f7ce33) |
| LS287 | El código de ingreso salía por mail desde un preview o una base sin marca; la IP del tope se tomaba de un encabezado falsificable. | Cualquiera que pida códigos; molestia a gente real. | Media | `ls/ls287-mails-ingreso-seguridad` (12ea6861), `ls/ls292-ip-del-pedido` (0f6b433c) |
| LS293 | El token del informe para la familia (vale como contraseña 30 días) llegaba a Sentry en la URL; `/aula/<código>` y la invitación se podían indexar. | Quien viera Sentry o buscara en Google. | Media | `ls/ls293-links-compartidos` (999395bc) |
| LS290 | Sentry recibía el valor citado en errores de Postgres; el claim del invitado perdía las listas de «tarea para varios alumnos». | Quien viera Sentry; el alumno perdía una tarea. | Media / baja | `ls/ls290-privacidad` (b4d10ea) |
| LS276 | Las respuestas 5xx mostraban el mensaje interno (`details`) en 56 rutas; cinco catches no registraban el error. | Cualquiera que provocara un error. | Media | `ls/ls276-sin-details` (c7639d3c, 935f75f4) |
| LS275 | La página de códigos de `/admin` confiaba en el layout para chequear al admin; el CSV de opiniones no tenía prueba de inyección. | Nadie hoy (defensa en profundidad). | Baja | loop4 (0716688a) |
| LS266 | Confirmar una corrección con nota `null`, vacía o `false` guardaba 0. | El propio docente, por error. | Baja | loop4 (cd2a0c67) |
| LS283 | `guest/claim` llamaba a `auth()` directo; ahora hay una guardia que exige sesión en cada ruta (12 públicas, cada una con motivo). | Nadie hoy. | Baja | `ls/ls283-guardia-sesion` (d573248a) |
| LS295 | 17 rutas daban 500 ante un cuerpo que no es JSON, a veces después de abrir uso de IA. | Cualquiera con sesión. | Baja | `ls/ls295-cuerpo-roto` (d5915545) |
| LS291, LS296, LS288 | El tope de intentos tenía dos valores (formulario y servidor); el banco medía caracteres y no bytes; errores en inglés o técnicos llegaban a la pantalla. | Nadie; errores confusos. | Baja | `ls/ls291-tope-intentos`, `ls/ls296-banco-bytes`, `ls/ls288-errores-amables` |
| LS263, LS193b | Revisiones sin bugs: LS263 (admin de programas, compartir, opinión); LS193b (las fallas de la regresión eran de las specs o de la infra, ninguna de la app). | — | — | loop4 (27264fdb) / `ls/ls193b-specs` |

LS262, LS264, LS265, LS267, LS260 y LS261 fueron lint, formato, el 404 en el marco e informes: no son de seguridad.

## 2. Decisiones para Mauro (de mayor a menor riesgo)

**1. El código del grupo se puede adivinar sin límite (LS293).**
`/aula/<código>` y el GET de unirse no tienen tope por IP. Son 6 caracteres de 32 (cerca de mil millones). Quien pruebe muchos códigos ve el nombre de la docente y los nombres de los alumnos que todavía no entraron.
- A) Tope por IP a los 404 de la vista previa. Barato; vale por instancia (en memoria).
- B) Además, mostrar los nombres solo después de que la persona escriba el suyo.
- C) Dejarlo como está.
Recomendación: A y B juntas.

**2. Un invitado puede dejar sin IA a todos los invitados (LS289).**
El tope de USD 3 por día para invitados es global. Con un código de grupo, alguien gasta ese tope y los invitados de todos los grupos quedan sin IA hasta el día siguiente.
- A) Sub-tope por grupo dentro del de USD 3.
- B) Tope por IP en la base (hoy son en memoria).
- C) Dejarlo.
Recomendación: A. Es un ítem de código, sin migración.

**3. No hay procedimiento para borrar una cuenta (LS290).**
Hoy sería un `DELETE FROM users` a mano. Toda clave a `users` es CASCADE o SET NULL, así que limpia casi todo, pero borra también `pagos` y `ai_usage_log`. Los textos libres de `feedback_reports` quedan.
- A) Un script en `scripts/`, primero con `--env=staging`, que anonimice los pagos en vez de borrarlos.
- B) Seguir a mano.
Recomendación: A, antes de borrar a un docente que pagó. Si hay obligación legal de guardar comprobantes, consultarlo.

**4. Quitar a un alumno no revoca su informe para la familia (LS290 y LS293).**
El link sigue vivo hasta que vence (30 días) o se revoca a mano.
- A) Revocarlo al quitar al alumno (cambio chico).
- B) Dejarlo.
Recomendación: A.

**5. El token del informe queda en los logs de Vercel (LS293).**
Va en la ruta, no se evita. Revisá cuánto tiempo guarda Vercel los logs y acortalo si se puede.

**6. El código del grupo no vence ni se renueva (LS293).**
Si se filtra, la docente solo puede cerrar el grupo. Un alumno quitado puede volver a entrar con el código (por diseño).
- A) Botón «Renovar código».
- B) Dejarlo.
Recomendación: A, cuando haya tiempo.

**7. Errores frecuentes entre docentes: la migración 074 (LS279).**
LS279b ya acota casi todo el cruce, sin migración. La 074 lo cierra del todo (guarda el grupo en cada error), pero hace falta backfill por inferencia.
Recomendación: no correrla hasta que haya alumnos con dos docentes de la misma materia. Aparte, decidí si «Ya lo superó» debe cerrar el error solo en el grupo propio.

**8. El claim del invitado deja 7 tablas con su id (LS290).**
`respuestas_reveladas`, `pistas_en_tareas`, `progreso_en_vivo`, `practicas_extra`, `avisos_lectura`, `avisos_guardados` y `diagnostico_resultados_impresos`. Tienen claves compuestas por intento: mover mal rompería la corrección.
Recomendación: ítem aparte, no urgente.

**9. El reintento de `generate-quiz` cuesta el doble (LS289).**
Si falla el primer intento, llama otra vez al modelo y el cupo cuenta una sola. Recomendación: dejarlo, cambia el comportamiento.

**10. Chicos, para cerrar.**
- `teacher/programs/cleanup-temp` no lo llama ningún cron: borrarlo o programarlo.
- Ids con decimales o exponente dan 500 en vez de 400 (helper `idPositivo`, postergado).
- La fecha de examen tiene un tope sugerido de dos años (LS270c, texto sin cambiar).
- Los textos nuevos de LS288 (tabla viejo → nuevo, en el informe) esperan tu aprobación.

## 3. Chequeos antes de publicar

1. **`AUTH_SECRET` en producción y en los previews.** Con LS285, si falta, cada pedido falla (Auth.js corta con `MissingSecret`) en vez de firmar con la clave pública. Un preview de Vercel también corre con `NODE_ENV=production`. En Vercel, Settings, Environment Variables: tiene que estar en **Production y Preview**, no vacía (una vacía cuenta como ausente), y distinta de la de staging. Si alguna vez faltó, las sesiones emitidas con la clave vieja son falsificables: rotarla las cierra a todas. No pegues el valor en ningún lado.
2. **La fila de `deployment_env` en producción.** Con LS287, los mails de ingreso y avisos solo salen si la base dice `production` (o cualquier cosa que no sea `staging`) y el deploy es de producción. Si la fila falta o la base no contesta, **no sale ningún mail**: es lo conservador. Consulta de solo lectura: `SELECT environment, origin_host FROM deployment_env;` debe dar una fila con `production`.
3. **La migración 057 en producción.** Sin ella, `/corregir` funciona pero no fija la primera selección: quien conozca la ruta puede pedir la clave pregunta por pregunta. La 060 depende de la 057 (índice sobre `respuestas_reveladas`).
4. **Migraciones pendientes.** Según `docs/informes/tanda-br-2026-12-11.md`, están corridas **solo en staging de la 067 a la 073**. Para producción, en orden y una por una (`npx tsx scripts/run-migration-NNN.ts`, pide el id del proyecto Neon): **067 a 073** si todavía no están (confirmalo con el lead; no tengo acceso a producción). Todas son aditivas y con válvula. Antes de la **073**, revisá que ningún alumno tenga dos materias activas del mismo programa: si las hay, el índice no se crea. Antes, comprobá que **054 a 066** ya estén en producción. Nada de esta ronda agrega una migración nueva (la 074 es solo una propuesta).
5. **`ADMIN_EMAILS` en Vercel (producción)** tiene tu mail; sin eso `/admin` da 404. Con `NEXT_PUBLIC_SITE_URL` cargada, los links usan el dominio propio.
6. **Orden de entrada:** varias de las ramas de la sección 1 (LS276, LS280, LS283, LS285, LS286, LS287, LS288, LS289, LS290, LS291 a LS293, LS295, LS296) todavía no están en `loop4/integracion`. Los commits de esa tabla marcados «loop4» ya están.
