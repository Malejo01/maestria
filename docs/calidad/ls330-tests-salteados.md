# LS330 · Los tests salteados de la suite

La suite completa dice «5 skipped (archivos), 12 skipped (tests)». Búsqueda de `it.skip`, `describe.skip`, `it.todo`, `skipIf`, `runIf`, `xit`, `xdescribe`: no hay ningún `skip` ni `todo` suelto. Los 5 archivos son `describe.skipIf(!PEDIDO)`, y los 12 tests son lo que tienen adentro. Los 5 son de la clase (a): dependen de la base de staging a propósito, y cada uno trae en su encabezado cómo correrlo.

| Archivo | Tests | Cómo se corre (PowerShell) | Qué hace con la base |
|---|---|---|---|
| `tests/a-reforzar-staging.test.ts` (P7) | 1 | `$env:A_REFORZAR_STAGING="1"; npx vitest run tests/a-reforzar-staging.test.ts` | Escribe un tema de prueba y lo borra; lee `.env.staging.local` |
| `tests/avisos-alumno-staging.test.ts` (P3) | 4 | `$env:AVISOS_STAGING="1"; npx vitest run tests/avisos-alumno-staging.test.ts` | Arma invitados, tareas y reportes ficticios y los borra; pide la 035 |
| `tests/errores-por-docente-staging.test.ts` (LS279b) | 3 | `$env:ERRORES_POR_DOCENTE_STAGING="1"; npx vitest run tests/errores-por-docente-staging.test.ts` | Datos `stg-ls279b-*`; usa `resolveDbTarget` y se niega si la marca no dice staging |
| `tests/esquema-real.test.ts` (O15) | 1 | `$env:ESQUEMA_REAL="1"; npx vitest run tests/esquema-real.test.ts` | Solo lee `information_schema` |
| `tests/planes-aula-staging.test.ts` (B1) | 3 | `$env:AULA_STAGING="1"; npx vitest run tests/planes-aula-staging.test.ts` | Docente y alumnos ficticios, borrados al final; pide la 037 |

## Clasificación

- **(a) Externo a propósito:** los 5 (12 tests). Quedan, sin cambios.
- **(b) Viejo o roto:** ninguno que se vea sin correrlos. Revisé que lo que importan exista (`lib/planes-server`, `scripts/lib/db-target`, `scripts/lib/schema-model`, `MAESTRIA_AULA_ALUMNOS_POR_CURSO` en `lib/planes.ts`) y que `avisos-alumno-staging` ya espera «sin racha» (AO4). **No los corrí**: escriben en staging y no tengo autorización para eso en este ítem.
- **(c) Sin hacer:** ninguno (no hay `it.todo`).

## Para Mauro o el lead

- Cuando haya una ventana con staging, correr los 5 una vez desde la raíz del repo principal (los worktrees no tienen `.env.staging.local`; solo `errores-por-docente-staging` lo busca en la carpeta principal por su cuenta). Si alguno falla, es la clase (b) y se arregla ahí.
- Tampoco son vitest los `test.skip` de `e2e/` (Playwright, excluidos de `vitest.config.ts`): esos se saltan por falta de ID o de clave de Resend y se corren a mano.
