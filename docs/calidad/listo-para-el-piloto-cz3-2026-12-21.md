# CZ3 · Listo para el piloto (21/12/2026)

Un script de **solo lectura** que dice qué falta antes de mandar los links, y el nivel de cada programa en la ficha del instituto (C206). No es una página (C164).

## Cómo correrlo

- **Staging:** `npx tsx scripts/qa/listo-para-el-piloto.ts --env=staging [--institucion=<id>] [--json]`
- **Producción (lo corre Mauro):** el mismo comando **sin** `--env=staging`. `scripts/lib/db-target.ts` pide escribir el id del proyecto de Neon antes de tocar nada (o `CONFIRM_PRODUCTION=<id>`, sin terminal). Desde la carpeta con `.env.local`.
- **Qué lee:** cada consulta pasa `esSoloLectura` (`lib/lectura-del-piloto.ts`) y corre en una transacción `READ ONLY`. Solo ids y conteos: ni nombres, ni mails, ni slugs, ni nada de alumnos. No escribe archivos.
- **Cómo sale:** una línea por revisión, `[LISTO]`, `[AVISO]` o `[FALTA]`, y un resultado final que es el peor de todas. Con `--json`, la misma lista. El script siempre termina con código 0 si pudo leer: el veredicto está en el texto.

## Qué quiere decir cada línea y qué se hace

| Línea | Estado | Condición (archivo) | Qué hacer |
|---|---|---|---|
| entorno | aviso | la base no tiene `deployment_env` (`scripts/017-deployment-env.sql`), o dice producción pero el host no es el de origen (`scripts/lib/db-target.ts:218-220`) | Si es staging recién clonado, marcarlo. Si no, revisar a qué base apunta el archivo `.env*` |
| migración 074 a 078 | **falta** | no existe lo que crea: 074 `instituciones.slug` (`scripts/074-portal-institucion.sql`), 075 `links_personales`, 076 `cursos_institucion`, 077 `cursos_institucion.sugerencia`, 078 `trabajos_entregados.corregido_el` | Correr `npx tsx scripts/run-migration-0NN.ts` (en producción, con el OK de Mauro). El código de `loop6` las usa |
| migración 079 | aviso | falta `autodidacta_resultados.movido_de` | Es opcional: sin ella, lo que la alumna practicó en otro aparato se archiva, como hasta ahora |
| instituto N | **falta** | portal prendido (`instituciones.portal_activo`), 1 o más docentes (`miembros_institucion.rol = 'docente'`) y **0 programas publicados de nivel Superior** (`lib/cursos-institucion-server.ts:93`, `:129`: eso es lo que pide armar un curso) | Asignar al instituto un programa Superior y publicado desde `/admin/instituciones/<id>`. Ahí cada programa muestra su nivel |
| instituto N | aviso | cursos abiertos (`cerrado_el IS NULL`) sobre un programa archivado, sin publicar, de otro nivel o de otro instituto (`lib/cursos-institucion-server.ts:71`, `:222`) | Esos links dejan de servir y el seguimiento queda vacío. Volver a publicar el programa o su nivel, o avisar a la docente que arme otro curso |
| instituto N | aviso | invitaciones de docente vencidas sin usar y ninguna vigente (duran 7 días: `lib/instituciones.ts:26`) | Generar una invitación nueva desde la ficha antes de mandar el link |
| migraciones 080 a 083 (L8-3, 26/12) | aviso | falta alguna de sus tablas o columnas: 080 el banco del programa, 081 el calendario y `pases_del_instituto`, 082 «¿Cómo te fue?», 083 `avisos_de_pedido`. Una migración a medias no cuenta | Correr la que falte. Cada una tiene su válvula: sin ella, esa función no aparece y el resto anda igual. El script no mira el `CHECK` de `mails_enviados` de la 083 |
| banco del instituto N (L8-3) | aviso | algún programa publicado sin ninguna pregunta activa en el banco (sin la 080 no sale la línea) | Con `MAESTRIA_BANCO_DEL_PROGRAMA=1` y `MAESTRIA_BANCO_TOPE_USD_POR_LOTE`, tocar «Armar banco» en `/admin/programas/<programa>`, de a una unidad. Cada lote gasta del pozo de 24 h (`AI_DAILY_BUDGET_USD`). «Armado» quiere decir al menos una pregunta activa, no todas las unidades |
| instituto N | listo | ninguna de las anteriores | El resumen trae los conteos: docentes, programas, cuántos publicados y cuántos Superior, cursos abiertos |

Los links de curso duran 30 días (`lib/cursos-institucion.ts:8`); el script cuenta los que siguen vigentes pero no avisa por los vencidos: la docente puede renovarlos.

Archivar un programa o cambiarle el nivel apaga sus cursos. Hoy no hay una confirmación en `/admin/programas`: sería un texto nuevo y queda para Mauro.

## La ficha

`app/admin/instituciones/[id]/page.tsx` le pasa `nivel` al editor (sin consultas nuevas: `listarProgramas()` ya lo trae) y `components/admin/instituciones/editor-de-institucion.tsx` lo muestra en la línea de la carrera, como `/admin/programas`. Es un dato, no un texto nuevo.

## Salida contra staging, 21/12/2026 (`--env=staging`, 4,8 s)

```
→ Destino: staging · <host de staging> · vía .env.staging.local
entorno: staging · instituto: todos los que tienen slug

[LISTO] entorno: Entorno: staging.
[AVISO] migración 079: Falta la 079 (opcional): sin ella, lo que la alumna practicó en otro aparato se archiva, como hasta ahora.
[LISTO] migraciones 074 a 078: Están la 074 a la 078.
[LISTO] instituto 3: Portal prendido. 1 docente, 11 programas asignados (10 publicados, 10 publicados de nivel Superior), 2 cursos abiertos.

Resultado: AVISO (0 falta, 1 aviso, 3 listo)
```

## Salida contra staging, 26/12/2026 (L8-3, `--env=staging`)

```
[LISTO] entorno: Entorno: staging.
[LISTO] migraciones 074 a 078: Están la 074 a la 079.
[LISTO] migraciones 080 a 083: Están la 080 a la 083.
[LISTO] instituto 3: Portal prendido. 1 docente, 12 programas asignados (10 publicados, 10 publicados de nivel Superior), 2 cursos abiertos.
[AVISO] banco del instituto 3: Banco armado (con alguna pregunta activa) en 4 de 10 programas publicados. …
Resultado: AVISO (0 falta, 1 aviso, 4 listo)
```

## Pruebas

- `lib/listo-para-el-piloto.test.ts`: los casos de la tanda, las consultas y el script (que use `resolveDbTarget`, `esSoloLectura` antes de conectarse y `readOnly: true`, y que no escriba).
- **Mutación anotada:** contar `publicados` en lugar de `publicadosSuperior` pone en rojo el primer caso (verificado el 21/12).
- `e2e/cz3-el-lunes.spec.ts`: lo corre el lead en :3100.
