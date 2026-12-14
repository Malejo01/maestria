# AV1 · Las tres personas, de punta a punta (7/12/2026)

e2e contra staging con la IA simulada (USD 0), sobre `tanda-au/integracion` (Next 16.5, todo AS → AU y LS1–LS6):

| Spec | Resultado | Video |
|---|---|---|
| `e2e/ar1-monica.spec.ts` (390 × 844) | ✅ 2,0 min | [monica.webm](monica.webm) |
| `e2e/ar1-laura.spec.ts` (1280) | ✅ 2,5 min | [laura.webm](laura.webm) |
| `e2e/ar1-martin.spec.ts` | ✅ 1,1 min | [martin.webm](martin.webm) |
| `e2e/as1-reintentar.spec.ts` | ✅ 14 s | — |
| `e2e/as2-elegir-alumnos.spec.ts` | ✅ 38 s | — |
| `e2e/as4-temario.spec.ts` | ✅ 18 s | — |

Único cambio: con un solo alumno particular, el diálogo después de mandar dice «La tarea ya está para Julieta.» (antes «…en el grupo.»); el spec de Mónica acepta las dos.

    $env:E2E_VIDEOS="docs/capturas/av1"; $env:AS1_DOCENTE_ID="<aa4-docente-… de scripts/seed-staging-docente-nuevo.ts>"
    npx playwright test e2e/ar1-monica.spec.ts e2e/ar1-laura.spec.ts e2e/ar1-martin.spec.ts e2e/as1-reintentar.spec.ts e2e/as2-elegir-alumnos.spec.ts e2e/as4-temario.spec.ts

En el CI corren en el job `e2e-ar1` de `.github/workflows/ci.yml` (pasos en `docs/ci-e2e.md`) cuando exista el secreto `DATABASE_URL_STAGING_CI` ([BLOQUEADO], de Mauro).
