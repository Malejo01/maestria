# LS504 · Regresión e2e sin IA (a medias)

Corrida del 12/12 sobre el lote 85 (`e15945c8`), **cortada por el apagón de las 7:27**: se vieron unas 30 de 224 pruebas. No sirve como regresión.

## Qué se vio
- **Pasaron:** `admin` (2), `accesibilidad` (docente claro y oscuro, alumna claro y oscuro a 390, visitante, invitado), `af7-recorrido` (/history de la alumna), `al4-humo` (3), `am5-revisar`, `an0-buscar` y el primer caso de `ah1-ingreso-email`.
- **Falló, sin investigar:** `ah1-ingreso-email.spec.ts:94` «código equivocado → dice qué hacer, y no entra» (5,8 s). Es un archivo en serie: los 5 casos que siguen no corrieron. No se sabe si es de la app o del entorno.
- Los `-` de `ac8`, `ad4`, `af7` (docentes), `ai6` y `ak4` son pruebas salteadas, no fallas.

## Cómo se retoma
`playwright.guard.config.ts` y `.e2e-guard/guard.ts` cortan con 503 toda llamada a una ruta con IA que el spec no simule. Los specs de `.e2e-guard/` son copias de `e2e/` y no se commitean: se vuelven a copiar, **sin** los que usan IA real:

- `aa4-registro.spec.ts`
- `ae5-recorrido.spec.ts`
- `ar1-laura.spec.ts`
- `ar1-martin.spec.ts`
- `ar1-monica.spec.ts`
- `bf2-carla.spec.ts`
- `bp-agus.spec.ts`
- `bp-br.spec.ts`
- `bp-laura.spec.ts`
- `bp-martin.spec.ts`
- `bp-monica.spec.ts`
- `bp-sofi.spec.ts`
- `bp-valen.spec.ts`
- `capturas-ayuda.spec.ts`
- `capturas-portada.spec.ts`
- `g1-recorrido.spec.ts`
- `ls170-capturas.spec.ts`
- `ls171-capturas.spec.ts`
- `ls187-tokens.spec.ts`

Los 5 archivos de `docs/capturas/af7-recorrido/` que reescribió la corrida quedan sin commitear en `.claude/worktrees/bd-a`.
