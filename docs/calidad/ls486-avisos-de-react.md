# LS486 · Avisos de React en la suite

## Medición

`components` y `app` completos con `--maxWorkers=2` (414 archivos, 3479 tests), con un colector sobre `console.error` que busca:
`Each child in a list should have a unique "key"`, `validateDOMNesting` / «cannot be a descendant of» / «cannot contain a nested», `for a non-boolean attribute`, `Unknown event handler property`, cambio entre input controlado y no controlado, `Function components cannot be given refs`.

Resultado: **cero ocurrencias** (ni en la salida cruda ni en el colector). Los de `act()` ya estaban resueltos en LS136b. No hubo bugs de pantalla que arreglar. `tests`, `lib` y `hooks` (que casi no renderizan) también corridos: sin ocurrencias. El colector se probó con una `key` faltante provocada a propósito (falla como corresponde).

## Guardia (para que no vuelvan)

- `tests/setup-vitest.ts` (ya era el `setupFiles` de todo vitest): espía `console.error`; si un test provoca uno de esos avisos, el test falla al terminar con «Aviso de React (LS486): arreglá la causa en el componente» y la primera línea del aviso. El aviso sigue saliendo por consola.
- `tests/lib/avisos-de-react.ts`: los patrones (con el porqué de cada uno) y `EXCEPCIONES` (archivo de test → motivo). Hoy vacía; solo puede achicarse, y `tests/avisos-de-react.test.ts` lo exige.
- Modo recolección: `AVISOS_DE_REACT_LOG=<archivo>` anota los avisos en vez de fallar (así se hizo la medición).
- `tests/avisos-de-react.test.ts` (9): cada patrón se reconoce; `act()` y errores propios no.

El espía de `console.error` se arma una vez por archivo (`beforeAll`) y el arreglo de avisos se vacía en cada test; no hay `vi.restoreAllMocks()` global, así que no pisa espías ajenos. Si un archivo restaura todos los espías en su propio `afterEach`, desde ese test la guardia deja de mirar en ese archivo (no falla de más, solo ve menos).

## Para Mauro

Nada. Sin cambios visibles.
