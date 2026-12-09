# e2e de las personas en el CI (BG3)

El job `e2e-ar1` de [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) corre de punta a punta a las personas con la **IA simulada** en el navegador (costo USD 0, ningún modelo se llama):

| Persona | Spec | Pantalla |
|---|---|---|
| Mónica | `e2e/ar1-monica.spec.ts` | 390 px |
| Laura | `e2e/ar1-laura.spec.ts` | 1280 px |
| Martín | `e2e/ar1-martin.spec.ts` | 1280 px |
| Valen (invitado) | `e2e/az-primera-vez.spec.ts`, `e2e/az-progreso.spec.ts` | 390 px |
| Sofi (alumna con cuenta) | los mismos dos de AZ | 390 px |
| Carla | `e2e/bf2-carla.spec.ts` (sin `BF2_IA_REAL`: todo simulado, incluido el PDF de `qa-fixtures/bf2`) | 390 px |

**La lista vive en un solo lugar:** `env.E2E_PERSONAS` del job `e2e-ar1`. Carla (BH1) ya está en la lista.

Los jobs conservan los nombres `e2e-ar1-chequeo` y `e2e-ar1` a propósito: si hay una branch protection que exige esos chequeos por nombre, renombrarlos la dejaría esperando para siempre. Mauro puede mirar *Settings → Branches*; si nada los exige, se pueden renombrar en un cambio aparte.

## Qué pasa hoy (sin el secreto)

Sin el secreto `DATABASE_URL_STAGING_CI`, `e2e-ar1-chequeo` publica un `::warning::` («los e2e de las personas no corrieron») y termina en verde; `e2e-ar1` queda «skipped». **Ningún build falla.** Cuando el secreto existe, el job empieza a correr solo, sin tocar el workflow.

## Pasos para Mauro

Usá placeholders como `<PROJECT_ID>`; no pegues ids ni connection strings en el repo, en un issue ni en un chat.

### 1. Una branch de Neon solo para el CI

Se clona de `staging` (que ya está anonimizada y marcada `staging`), no de producción: así nunca hay datos reales en el CI.

```bash
neonctl branches create --project-id <PROJECT_ID> --name ci-e2e --parent staging
```

(Equivalente en la consola de Neon: *Branches → Create branch*, nombre `ci-e2e`, origen `staging`, *Now*.)

Sacá su connection string (pooled) sin imprimirla en un lugar compartido:

```bash
neonctl connection-string ci-e2e --project-id <PROJECT_ID> --pooled
```

### 2. Dejarla lista: marca, migraciones, anonimización

**Antes, guardá una copia de tu `.env.staging.local`** (por ejemplo `.env.staging.local.respaldo`): es el mismo archivo que usa `npm run dev:staging` y lo vas a pisar. Poné esa connection string en un `.env.staging.local` **temporal** (ese archivo no se commitea) y, desde la raíz del repo:

```bash
# 1) comprobar que dice staging (el ingreso de desarrollo lo exige) — sale de la fila deployment_env
npx tsx scripts/anonymize-staging.ts --env=staging

# 2) migraciones al día: la última es la 066 (instituciones). Correr las que falten, de a una, en orden
npx tsx scripts/run-migration-0NN.ts --env=staging
```

Si staging ya estaba al día y anonimizada, el clon hereda todo y el paso 1 solo reconfirma (es idempotente y se niega a marcar `staging` si queda un email real). Si staging está atrasada en migraciones, hay que correrlas también en `ci-e2e` (y en `staging`). Detalle en [docs/staging.md](staging.md) §2.2 y §3. **No hace falta sembrar datos:** cada spec crea su docente `stg-…@staging.invalid`, sus grupos y sus alumnos, y los borra al terminar.

Después devolvé tu `.env.staging.local` de siempre desde la copia (o borrá el temporal si no tenías uno).

### 3. Cargar el secreto en GitHub

```bash
gh secret set DATABASE_URL_STAGING_CI --repo <OWNER>/<REPO>
```

`gh` pide el valor por la entrada estándar (pegá la connection string del paso 1 y Enter); no lo pongas en la línea de comando para que no quede en el historial.

### 4. Verificar que el job corrió

1. Abrí un PR (o hacé un push a `main`) y entrá a *Actions → CI*.
2. `e2e-ar1-chequeo` ya no debe mostrar el aviso amarillo «DATABASE_URL_STAGING_CI no está configurado».
3. `e2e-ar1` deja de estar «skipped» y corre los specs de la lista. Deben pasar los seis archivos de la lista (el recuento de tests es mayor: Playwright corre cada uno en móvil y escritorio), con la tabla de arriba.
4. Si falla, bajá el artefacto `e2e-ar1` (videos `.webm` y trazas de Playwright) de la corrida.

Para ver el aviso de nuevo y comprobar que se saltea: `gh secret delete DATABASE_URL_STAGING_CI`.

## Riesgos conocidos

- **Nunca corrió en GitHub:** todo se probó contra el staging local. Si el servidor pide otra variable al arrancar en el runner, se agrega en el paso «Escribir .env.staging.local».
- Si la branch `ci-e2e` queda atrás de las migraciones del repo, los specs fallan con errores de columnas inexistentes: corré las migraciones nuevas también ahí.
- El secreto nunca debe apuntar a producción: sin la fila `staging` el ingreso de desarrollo no existe y la primera prueba falla al entrar.
