# LS439 · Ruido de la suite

Medido con `npx vitest run components app hooks --maxWorkers=2` (415 archivos, 3440 tests) y, aparte, `lib tests scripts` (585 archivos, 7405 tests).
Los avisos de React (`act()`, keys, props desconocidos en el DOM, «not wrapped») ya estaban en 0 desde LS136, LS136b y LS143: no queda ninguno.

| Tipo | Antes | Después |
| --- | --- | --- |
| `act()` / «not wrapped» | 0 | 0 |
| keys repetidas o faltantes | 0 | 0 |
| props desconocidos en el DOM | 0 | 0 |
| errores esperados que se loguean (console.error/warn) | 0 | 0 |
| jsdom «Not implemented: navigation to another Document» | 3 (1 archivo) | 0 |
| `lib tests scripts` | 0 | 0 |

## Lo único que quedaba

`app/(publica)/preparar/page.br2.test.tsx`, el caso «al entrar deja el programa y el código recordados»: tocar «Entrá con Google» llamaba al `signIn` real de `next-auth/react`, que navega y hace avisar a jsdom (3 líneas).
Arreglo (solo test): `next-auth/react` se cambia por un espía y el caso ahora además afirma que se pidió `signIn('google', { callbackUrl })` con la vuelta al programa. Sin silenciar la consola.

## Sin tocar

- Aviso de Vite al arrancar vitest («ESM syntax in a file loaded as CommonJS», `vitest.config.ts`): sale de la herramienta, no de un test. Arreglarlo es renombrar el archivo a `.mts`, y `CLAUDE.md` lo enlaza como `vitest.config.ts`: queda para cuando el lead decida.
- Los avisos de Radix («DialogContent requires a DialogTitle») ya los vigila `tests/dialogos-con-titulo.test.ts` (LS86).
