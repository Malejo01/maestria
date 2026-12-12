# LS300 · Resumen de la ronda de seguridad (LS263 a LS316)

Fecha: 11/12/2026. Para Mauro. Tres partes: qué se arregló, qué tenés que decidir (por prioridad) y qué se revisó sin encontrar nada. El detalle de cada ítem está en su informe de `docs/calidad/`; acá solo va lo que hace falta para decidir.

**Dónde está cada cosa.** Todo lo de la parte 1 ya entró en `loop4/integracion`, salvo lo marcado con (rama): LS293, LS295, LS298/298b, LS299, LS305b/c, LS306, LS312, LS316 y las guardias de tests LS302 a LS310. Los informes de LS293, LS306, LS309 y LS312 también están todavía en sus ramas (`ls/ls293-links-compartidos`, `ls/ls306-exposicion`, `docs/ls309-rendimiento`, `ls/ls312-401-o-403`).

## 1. Arreglado en el loop

Gravedad entre paréntesis: **alta** = plata, sesiones o datos de otras personas; **media** = costo, privacidad menor o abuso con cuenta; **baja** = error visible o defensa en profundidad.

- **LS285** (alta): sin `AUTH_SECRET`, la sesión se firmaba con una clave escrita en el repo público; ahora no hay clave de respaldo en producción. Y el proxy normaliza la ruta (`//`, `%xx`, mayúsculas, `./`) antes de bloquear `/teacher`, `/api/teacher` y `/admin`.
- **LS274** (alta): un pago cobrado cuya acreditación fallaba quedaba sin plan, y el reintento podía acreditar dos veces; ahora se reintenta sin duplicar (y `/admin/salud` lo muestra: LS277).
- **LS294b** (media): el repaso mostraba la clave de un cuestionario que el alumno todavía podía rendir en otro grupo.
- **LS305** (media): el cron de respaldo corría en un preview y podía pisar el respaldo de producción del día; ahora solo en producción, y que falle la limpieza de viejos ya no tira el respaldo subido.
- **LS305b/c** (media, rama): el respaldo no incluía las bajas de mails, el registro de envíos ni los destinatarios de «tarea para varios» (restaurar reenviaba mails); y restaurar un respaldo viejo vaciaba esas tablas por CASCADE sin avisar.
- **LS278, LS279b** (media): el filtro «sin respuestas» y los errores frecuentes se mezclaban entre docentes.
- **LS272, LS282** (media/baja): tope de intentos saltable con dos entregas a la vez, fechas inválidas, nombres sin tope, intentos con el mismo número.
- **LS273** (media): un docente podía guardar cuestionarios o materias gigantes.
- **LS270** (media): «Me preparo solo» daba pases de décadas con una fecha en 2099.
- **LS280, LS289** (media): las rutas de IA del alumno y del docente no tenían tope de entrada; ahora sí (costo).
- **LS286, LS286b, LS296** (media): `.docx` «bomba», entidades numéricas fuera de rango, subidas vencidas sin borrar, el banco medía caracteres y no bytes.
- **LS287, LS292** (media): el código de ingreso salía por mail desde un preview o una base sin marca; la IP del tope salía de un encabezado falsificable.
- **LS293** (media, rama): el token del informe para la familia llegaba a Sentry en la URL; `/aula/<código>` y la invitación se podían indexar.
- **LS290** (media/baja): Sentry recibía valores citados en errores de Postgres; el claim del invitado perdía las listas de «tarea para varios».
- **LS276** (media): 56 rutas devolvían el mensaje interno de un 5xx.
- **LS298/298b** (baja, rama): ids fuera del rango entero o con NUL daban 500; ahora 400 o 404.
- **LS299** (media, rama): la vista previa del código de grupo (`/aula` y el GET de unirse) tiene su propio tope por IP.
- **LS295** (baja, rama): 17 rutas daban 500 ante un cuerpo que no es JSON, a veces después de abrir uso de IA.
- **LS297** (baja): HSTS declarado en el repo; la cookie del consentimiento lleva `Secure` con https.
- **LS316** (media, rama): el aviso semanal recorría todos los docentes en serie y, si se cortaba, dejaba siempre a los mismos sin aviso; ahora de a 3, los pendientes primero y corte limpio a los 240 s.
- **LS275, LS266, LS283, LS291, LS288** (baja): chequeo de admin en la página de códigos, confirmar una corrección con nota vacía guardaba 0, guardia de sesión en cada ruta, un solo tope de intentos, errores en castellano.

## 2. Para Mauro, por prioridad

### Urgente, antes de publicar

1. **`AUTH_SECRET` en Production y en Preview** (LS285). Si falta o está vacío, cada pedido falla (es lo correcto). Tiene que ser distinto del de staging. Si alguna vez faltó, rotarlo cierra las sesiones falsificables. No lo pegues en ningún lado.
2. **La fila `deployment_env` de producción** (LS287). Sin una fila que diga `production`, no sale ningún mail (es lo conservador). Consulta de solo lectura: `SELECT environment, origin_host FROM deployment_env;`.
3. **Verificar que la migración 057 está en producción** (LS294). Según el roadmap ya se corrió con la cadena AH a AL (`main` tiene todo hasta la 066), así que debería estar; confirmalo con la consulta de solo lectura de [`ls321-migraciones.md`](ls321-migraciones.md). Si faltara, `/corregir` funciona pero no fija la primera respuesta (se pueden pedir las claves pregunta por pregunta) y la 070 y la 060 no corren: correrla antes que nada. `tieneLa057` falla abierta a propósito (cerrarla cortaría correcciones); la decisión de cerrarla va después de verificar.
4. **Los `.map` y el token de Sentry** (LS306). Abrí en producción la URL de un chunk `_next/static/chunks/<alguno>.js` con `.map` al final: tiene que dar 404. Confirmá que `SENTRY_AUTH_TOKEN` está en Production y Preview. Un `.map` publicado muestra el código de la app, no secretos.
5. **Respaldo diario configurado de verdad** (LS305). `RESPALDO_SECRETO` tiene que valer lo mismo que `CRON_SECRET` (Vercel solo manda esa) y tiene que estar `BLOB_READ_WRITE_TOKEN`; si no, da 401 o 503 todos los días y solo `/admin/salud` lo cuenta. Mirá que muestre un respaldo de hoy.
6. **Migraciones de producción, de la 067 a la 073** (siete, todas en `loop4/integracion` y corridas en staging; ninguna rama suma otra). La lista exacta, en orden, con el comando, la válvula de cada una y los dos cuidados (la 068 rellena datos y la 073 puede fallar si hay duplicados) está en [`ls321-migraciones.md`](ls321-migraciones.md). Corrélas una por una, antes de mergear la PR.
7. **`ADMIN_EMAILS` en Production** con tu mail (sin eso `/admin` da 404) y `NEXT_PUBLIC_SITE_URL`.

### Importante

- **Cifrar el respaldo JSON y fijar la retención** (LS305). Hoy es privado pero sin passphrase, con nombres, emails y respuestas de alumnos (incluidos menores), 14 días. Recomendación: cifrarlo con passphrase como el `pg_dump`.
- **Sumar al respaldo** `banco_guardadas` y las tres tablas de instituciones (LS305b: sin datos personales; perderlas es perder trabajo). Quedan para tu decisión `hitos_docente` (consentimiento de Meta) y `opiniones_materia` (comentarios libres). Recomendación: sumar las cuatro primeras.
- **El código del grupo se puede adivinar** (LS293, LS299): el tope por IP de la vista previa ya está (rama). Falta mostrar los nombres de los alumnos pendientes solo después de que la persona escriba el suyo. Recomendación: hacerlo.
- **Un invitado puede dejar sin IA a todos los invitados** (LS289): el tope de USD 3 diarios es global. Recomendación: sub-tope por grupo (código, sin migración).
- **Borrar una cuenta no tiene procedimiento** (LS290): hoy es un `DELETE FROM users` a mano, que borra también `pagos` y `ai_usage_log`. Recomendación: un script con `--env=staging` primero, que anonimice los pagos; si hay obligación legal de guardar comprobantes, consultarlo.
- **Informe para la familia al quitar a un alumno** (LS290, LS293, [LS328](ls328-informe-familia.md)): resuelto en LS328b. Al quitarlo de todos los grupos de esa docente, sus links se revocan (para revisar). Antes el link dejaba de mostrar datos, pero revivía al volver a sumarlo.
- **Aviso semanal** (LS316): Vercel no reintenta crons. Si la respuesta trae `sinProcesar` mayor que 0, llamar la ruta a mano o sumar un segundo horario en `vercel.json`.
- **Revisión de la corrección sin fuga de claves** (LS294): sin fuga directa, pero quedan seis observaciones (invitados con pins nuevos, quemar un intento revela la clave, el repaso muestra `is_correct`, la práctica se corrige en el cliente, `explain-error`/`revancha`/`grade-short-answer` como oráculo de IA). Ninguna urgente; están en el informe del lead.
- **Dependencias** (LS303): sin avisos críticos. El único arreglo del aviso alto de `zod` es pasar de la línea 3 a la 4 (migración de código, tanda propia); lo de `@vercel/blob` espera a Vercel. Recomendación: planificar la tanda de zod, sin urgencia.

### Cuando se pueda

- **CSP en bloqueo, chequeo de `Origin` en el proxy y HSTS con `includeSubDomains`/`preload`** (LS297): defensa en profundidad; la CSP, después de mirar los reportes de Sentry. Recomendación: la CSP primero.
- **Botón «Renovar código» del grupo** (LS293): el código no vence ni se renueva.
- **Logs de Vercel** guardan el token del informe en la ruta (LS293): revisar y acortar la retención.
- **`server-only`** en los módulos de servidor (LS306): defensa en profundidad; toca `vitest.config.ts`. Hoy lo cubre una guardia de tests.
- **Migración 074** (errores frecuentes por grupo, LS279) y **un índice en `classroom_assignments (teacher_quiz_id)`** (LS309): recién cuando haya volumen real o alumnos con dos docentes de la misma materia. Las propuestas de rendimiento de LS309 (LS313 y LS314 ya hicieron las más baratas) siguen en ese informe.
- **El claim del invitado deja 7 tablas con su id** (LS290) y **el reintento de `generate-quiz` cuesta el doble** (LS289): dejarlos; cambian comportamiento.
- **Chicos**: `maxDuration` del respaldo en 60 s (subir a 300); `cleanup-temp` sin cron; ids con decimales dan 500 (`idPositivo`); tope sugerido de dos años a la fecha de examen (LS270c); textos de LS288 por aprobar; PDF sin tope de páginas y doble decodificación en tablas de Word (LS286); 401 y 403 mezclados en rutas del docente (LS312); `err.cause` en un log de `generate-quiz` (LS306).

## 3. Revisado sin hallazgos

- **Proxy y roles** (LS263, LS285): admin de programas, compartir, opinión y rutas del docente, tras arreglar la normalización.
- **Corrección sin claves al alumno** (LS294): la lista blanca de preguntas, el desorden firmado y el recálculo en el servidor se sostienen.
- **XSS** (LS304): KaTeX con `trust:false`, guardias sobre los lugares que escriben HTML, los `javascript:`, el markdown de la IA y el contenido de ayuda; sin XSS explotable (rama).
- **SQL dinámico** (LS301): sin inyección; hay una guardia contra `unsafe` y `sql(string)`.
- **Exposición al compilar** (LS306): las `NEXT_PUBLIC_*` no son secretos, ningún componente de cliente alcanza módulos de servidor, `public/` limpio (guardia nueva).
- **Cookies, CORS y CSRF** (LS297): sin CORS abierto, `SameSite=Lax` en todo, ningún GET escribe.
- **El aviso falso de «sesión vencida»** (LS312): solo lo emite el proxy; un usuario con sesión no lo ve.
- **Crons** (LS305): secreto en tiempo constante, idempotentes, horarios en hora argentina bien.
- **Banco, reparto e institución** (LS298): sin otros bugs además de los ids fuera de rango.
- **Regresión de e2e** (LS193b): las fallas eran de las specs o de la infra, ninguna de la app.
- **Lint, formato, 404 e informes** (LS260 a LS267): no son de seguridad.
